// transport.ts — THE MEDIA SEAM for voice comms (design §0 D2).
//
// Everything media-shaped lives behind this file's one factory. v1's
// transport is a WebRTC full mesh over the game's own signaling
// mailbox: one RTCPeerConnection per remote member, the local capture
// stream attached at the factory, remote audio played through plain
// <audio> elements this module owns.
//
// THE NAMED GAP: there is NO relay. `VOICE_ICE_SERVERS` carries STUN
// only — a peer whose network refuses direct paths (symmetric NAT,
// hard firewall) never reaches "live"; the roster shows it honestly as
// "unreachable" and nobody fakes otherwise. A TURN server (or an SFU)
// is the future tenant of this seam: it changes VOICE_ICE_SERVERS and
// the peer factory below, and NOTHING else in voice comms.
//
// No-mic safety: with no local stream the factory still builds — peers
// connect receive-only, so a player whose mic is closed hears the room
// (hearing was never gated; only SENDING needs the verified-open mic).

/** The transport's identity — one string, so the checkpoint and any
 *  future swap name the same thing. */
export const VOICE_TRANSPORT = "webrtc-mesh-v1" as const;

/** STUN only in v1 (see the header: no relay exists in this stack). */
export const VOICE_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

export type PeerMediaState = "connecting" | "live" | "unreachable";

export interface VoicePeer {
  accountId: string;
  state: PeerMediaState;
}

export interface VoiceTransport {
  /** Connect (or recognize) one peer. Idempotent per account. The
   *  IMPOLITE side (lower account id) initiates the offer — a fixed
   *  rule both ends compute identically, so offers never collide. */
  ensurePeer(accountId: string): void;
  /** Forget a peer (left the room, or the roster dropped them). */
  dropPeer(accountId: string): void;
  /** Apply one signaling envelope from a peer. */
  handleSignal(fromAccount: string, kind: "offer" | "answer" | "ice", payload: string): Promise<void>;
  /** Swap the sending stream (mic opened → attach; closed → detach).
   *  This is the ONLY way audio starts or stops flowing to the room,
   *  and it is driven exclusively by the player's own switch/proof. */
  setLocalStream(stream: MediaStream | null): void;
  /** Tear everything down (leaving the room / unmount). */
  dispose(): void;
}

export interface VoiceTransportDeps {
  /** Post one envelope to a peer (the voiceSignalFn door). */
  sendSignal: (toAccount: string, kind: "offer" | "answer" | "ice", payload: string) => void;
  onPeerState: (accountId: string, state: PeerMediaState) => void;
  /** Injected for tests; the app uses the platform constructor. */
  peerCtor?: typeof RTCPeerConnection | null;
  meAccountId: string;
}

interface PeerRec {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement | null;
  makingOffer: boolean;
}

function browserPeerCtor(): typeof RTCPeerConnection | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { RTCPeerConnection?: typeof RTCPeerConnection }).RTCPeerConnection ?? null;
}

export function createVoiceTransport(deps: VoiceTransportDeps): VoiceTransport | null {
  const Ctor = deps.peerCtor === undefined ? browserPeerCtor() : deps.peerCtor;
  if (!Ctor) return null;
  const peers = new Map<string, PeerRec>();
  let localStream: MediaStream | null = null;
  let disposed = false;

  const attachLocal = (pc: RTCPeerConnection) => {
    if (!localStream) return;
    const have = new Set(pc.getSenders().map((s) => s.track?.id));
    for (const track of localStream.getAudioTracks()) {
      if (!have.has(track.id)) {
        try {
          pc.addTrack(track, localStream);
        } catch {
          /* a torn-down pc refuses; its state events carry the truth */
        }
      }
    }
  };

  const detachLocal = (pc: RTCPeerConnection) => {
    for (const sender of pc.getSenders()) {
      if (sender.track && sender.track.kind === "audio") {
        try {
          pc.removeTrack(sender);
        } catch {
          /* already gone */
        }
      }
    }
  };

  const makePeer = (accountId: string): PeerRec => {
    const pc = new Ctor({ iceServers: VOICE_ICE_SERVERS });
    const rec: PeerRec = { pc, audio: null, makingOffer: false };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        deps.sendSignal(accountId, "ice", JSON.stringify(ev.candidate.toJSON()));
      }
    };
    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream || typeof document === "undefined") return;
      if (!rec.audio) {
        rec.audio = document.createElement("audio");
        rec.audio.autoplay = true;
        // Remote audio is not the game's music/SFX bus: the officer's
        // mute law governs system speech, not a teammate's voice.
        rec.audio.dataset.voicePeer = accountId;
        document.body.appendChild(rec.audio);
      }
      rec.audio.srcObject = stream;
    };
    pc.onconnectionstatechange = () => {
      if (disposed) return;
      if (pc.connectionState === "connected") deps.onPeerState(accountId, "live");
      else if (pc.connectionState === "failed") deps.onPeerState(accountId, "unreachable");
      else if (pc.connectionState === "disconnected") deps.onPeerState(accountId, "connecting");
    };
    attachLocal(pc);
    peers.set(accountId, rec);
    return rec;
  };

  const offerTo = async (accountId: string, rec: PeerRec) => {
    if (rec.makingOffer || disposed) return;
    rec.makingOffer = true;
    try {
      const offer = await rec.pc.createOffer();
      await rec.pc.setLocalDescription(offer);
      deps.sendSignal(accountId, "offer", JSON.stringify(rec.pc.localDescription));
    } catch {
      deps.onPeerState(accountId, "unreachable");
    } finally {
      rec.makingOffer = false;
    }
  };

  return {
    ensurePeer(accountId) {
      if (disposed || peers.has(accountId)) return;
      const rec = makePeer(accountId);
      deps.onPeerState(accountId, "connecting");
      // One fixed initiator rule, computed identically on both ends.
      if (deps.meAccountId < accountId) void offerTo(accountId, rec);
    },
    dropPeer(accountId) {
      const rec = peers.get(accountId);
      if (!rec) return;
      peers.delete(accountId);
      try {
        rec.pc.close();
      } catch {
        /* already closed */
      }
      if (rec.audio) {
        rec.audio.srcObject = null;
        rec.audio.remove();
      }
    },
    async handleSignal(fromAccount, kind, payload) {
      if (disposed) return;
      let data: unknown;
      try {
        data = JSON.parse(payload);
      } catch {
        return; // a malformed envelope dies here, never as a crash
      }
      const rec = peers.get(fromAccount) ?? makePeer(fromAccount);
      try {
        if (kind === "ice") {
          await rec.pc.addIceCandidate(data as RTCIceCandidateInit);
        } else {
          await rec.pc.setRemoteDescription(data as RTCSessionDescriptionInit);
          if (kind === "offer") {
            attachLocal(rec.pc);
            const answer = await rec.pc.createAnswer();
            await rec.pc.setLocalDescription(answer);
            deps.sendSignal(fromAccount, "answer", JSON.stringify(rec.pc.localDescription));
          }
        }
      } catch {
        /* a refused description/candidate: the connection-state events
           carry the honest outcome (connecting → unreachable) */
      }
    },
    setLocalStream(stream) {
      localStream = stream;
      for (const rec of peers.values()) {
        if (stream) attachLocal(rec.pc);
        else detachLocal(rec.pc);
      }
    },
    dispose() {
      disposed = true;
      for (const id of [...peers.keys()]) this.dropPeer(id);
    },
  };
}
