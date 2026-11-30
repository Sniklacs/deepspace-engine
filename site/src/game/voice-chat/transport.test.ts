// transport.test.ts — THE MEDIA SEAM with a fake RTCPeerConnection:
// the mesh discipline (one initiator rule, signals flowing both ways,
// malformed envelopes dying quietly) without a network or a browser.
import { describe, expect, test } from "bun:test";
import { createVoiceTransport } from "./transport";

class FakePc {
  static last: FakePc | null = null;
  connectionState = "new";
  localDescription: unknown = null;
  onicecandidate: ((ev: { candidate: { toJSON(): unknown } | null }) => void) | null = null;
  ontrack: unknown = null;
  onconnectionstatechange: (() => void) | null = null;
  addedIce: unknown[] = [];
  remoteDescriptions: unknown[] = [];
  senders: Array<{ track: { id: string; kind: string } }> = [];
  closed = false;
  constructor(public config: unknown) {
    FakePc.last = this;
  }
  getSenders() {
    return this.senders;
  }
  addTrack(track: { id: string; kind: string }) {
    this.senders.push({ track });
  }
  removeTrack(sender: { track: { id: string } }) {
    this.senders = this.senders.filter((s) => s.track.id !== sender.track.id);
  }
  async createOffer() {
    return { type: "offer", sdp: "fake-offer" };
  }
  async createAnswer() {
    return { type: "answer", sdp: "fake-answer" };
  }
  async setLocalDescription(d: unknown) {
    this.localDescription = d;
  }
  async setRemoteDescription(d: unknown) {
    this.remoteDescriptions.push(d);
  }
  async addIceCandidate(c: unknown) {
    this.addedIce.push(c);
  }
  close() {
    this.closed = true;
  }
}

function rig(me: string) {
  const sent: Array<{ to: string; kind: string; payload: string }> = [];
  const states: Array<{ id: string; state: string }> = [];
  const pcs: FakePc[] = [];
  const Ctor = class extends FakePc {
    constructor(config: unknown) {
      super(config);
      pcs.push(this);
    }
  } as unknown as typeof RTCPeerConnection;
  const transport = createVoiceTransport({
    meAccountId: me,
    peerCtor: Ctor,
    sendSignal: (to, kind, payload) => sent.push({ to, kind, payload }),
    onPeerState: (id, state) => states.push({ id, state }),
  });
  return { transport: transport!, sent, states, pcs };
}

describe("the mesh discipline", () => {
  test("no RTCPeerConnection on the platform = no transport, honestly null", () => {
    const t = createVoiceTransport({
      meAccountId: "a",
      peerCtor: null,
      sendSignal: () => {},
      onPeerState: () => {},
    });
    expect(t).toBeNull();
  });

  test("the lower account id initiates; the higher waits for the offer", async () => {
    const low = rig("acct-a");
    low.transport.ensurePeer("acct-b");
    await new Promise((r) => setTimeout(r, 0));
    expect(low.sent.some((s) => s.kind === "offer" && s.to === "acct-b")).toBe(true);

    const high = rig("acct-b");
    high.transport.ensurePeer("acct-a");
    await new Promise((r) => setTimeout(r, 0));
    expect(high.sent.some((s) => s.kind === "offer")).toBe(false);
  });

  test("an incoming offer is answered; an answer is applied; ice accumulates", async () => {
    const r = rig("acct-b");
    await r.transport.handleSignal("acct-a", "offer", JSON.stringify({ type: "offer", sdp: "x" }));
    expect(r.sent.some((s) => s.kind === "answer" && s.to === "acct-a")).toBe(true);
    await r.transport.handleSignal("acct-a", "ice", JSON.stringify({ candidate: "c1" }));
    expect(r.pcs[0].addedIce).toHaveLength(1);
  });

  test("a malformed envelope dies quietly", async () => {
    const r = rig("acct-a");
    await expect(r.transport.handleSignal("acct-b", "offer", "not json{")).resolves.toBeUndefined();
    expect(r.pcs).toHaveLength(0);
  });

  test("dropPeer closes the connection; dispose closes them all", () => {
    const r = rig("acct-a");
    r.transport.ensurePeer("acct-b");
    r.transport.ensurePeer("acct-c");
    r.transport.dropPeer("acct-b");
    expect(r.pcs[0].closed).toBe(true);
    expect(r.pcs[1].closed).toBe(false);
    r.transport.dispose();
    expect(r.pcs[1].closed).toBe(true);
  });

  test("setLocalStream attaches on open and detaches on close — the only sending switch", () => {
    const r = rig("acct-a");
    r.transport.ensurePeer("acct-b");
    const track = { id: "t1", kind: "audio" };
    const stream = { getAudioTracks: () => [track] } as unknown as MediaStream;
    r.transport.setLocalStream(stream);
    expect(r.pcs[0].getSenders().map((s) => s.track.id)).toContain("t1");
    r.transport.setLocalStream(null);
    expect(r.pcs[0].getSenders()).toHaveLength(0);
  });
});
