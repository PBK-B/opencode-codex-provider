import path from "node:path";

export function isPathInsideRoot(targetPath: string, rootPath: string): boolean {
  if (targetPath.length === 0) {
    return false;
  }

  const normalizedRoot = path.resolve(rootPath);
  const normalizedTarget = path.resolve(targetPath);
  const relativePath = path.relative(normalizedRoot, normalizedTarget);

  return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}
