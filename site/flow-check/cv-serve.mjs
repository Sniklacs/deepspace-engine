// cv-serve.mjs — the crossing crew's name for the shared dist server.
// A one-line import shim, NOT a fork: the server is serve-dist.mjs,
// loaded in-process so this process carries a crew-scoped name.
// Why a scoped name exists: a neighbouring crew's drive launcher
// frees its rig by kill -9 over every process whose command line
// matches "tls-front|serve-dist" — unscoped by bind or worktree —
// and killed this crew's rig servers mid-drive twice on Nov 14.
// Rig cleanup should target a crew's OWN pids; until it does, this
// crew's rig answers to its own name. Behaviour is byte-identical:
// serve-dist.mjs resolves its site dir from its own module URL and
// reads the port from argv, both unaffected by the import.
import "./serve-dist.mjs";
