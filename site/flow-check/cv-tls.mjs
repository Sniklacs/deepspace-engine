// cv-tls.mjs — the crossing crew's name for the shared TLS front.
// One-line import shim; see cv-serve.mjs for why the scoped name
// exists. tls-front.mjs configures itself from env only, so the
// import changes nothing but the process's command-line name.
import "./tls-front.mjs";
