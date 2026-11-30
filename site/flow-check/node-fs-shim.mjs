// Browser shim for node:fs in the capture bundle ONLY: presence
// without persistence. existsSync says no (callers take their
// fallback path); anything that truly reads throws plainly.
function unavailable(name) {
  return () => {
    throw new Error(`fs.${name} is unavailable in the capture harness`);
  };
}
export const existsSync = () => false;
export const readFileSync = unavailable("readFileSync");
export const writeFileSync = unavailable("writeFileSync");
export const mkdirSync = () => undefined;
export const rmSync = () => undefined;
export const readdirSync = () => [];
export const statSync = unavailable("statSync");
export default { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync };
