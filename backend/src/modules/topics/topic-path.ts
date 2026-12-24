/**
 * Slug de um nome de tema: sem acento, minúsculo, só [a-z0-9-]. É o pedaço do path materializado,
 * então não pode ter "/" (separador) nem "%"/"_" (curingas do LIKE da busca por ramo).
 */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'tema';
}

export function childPath(parentPath: string | null, slug: string): string {
  return parentPath ? `${parentPath}/${slug}` : slug;
}

/** O tema e tudo abaixo dele: path igual ou começando com "<path>/". */
export function branchWhere(path: string) {
  return { OR: [{ path }, { path: { startsWith: `${path}/` } }] };
}

/** b está no ramo de a (inclusive a própria a)? */
export function inBranch(ancestorPath: string, path: string): boolean {
  return path === ancestorPath || path.startsWith(`${ancestorPath}/`);
}
