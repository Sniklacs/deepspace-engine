// Browser shims for node builtins in the capture bundle ONLY.
// Server modules (store.ts, auth.ts) reach the harness graph
// transitively; their top-level code computes paths (path.join at
// import time) and would crash against vite's browser-external stub.
// These shims are just real enough for module init on surfaces the
// harness never drives into actual persistence or hashing.
const posix = {
  sep: "/",
  join: (...parts) => parts.filter(Boolean).join("/").replace(/\/{2,}/g, "/"),
  resolve: (...parts) => parts.filter(Boolean).join("/").replace(/\/{2,}/g, "/"),
  dirname: (p) => p.slice(0, Math.max(0, p.lastIndexOf("/"))) || "/",
  basename: (p) => p.slice(p.lastIndexOf("/") + 1),
  extname: (p) => {
    const b = p.slice(p.lastIndexOf("/") + 1);
    const i = b.lastIndexOf(".");
    return i > 0 ? b.slice(i) : "";
  },
};
export default posix;
export const { sep, join, resolve, dirname, basename, extname } = posix;
