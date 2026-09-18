/**
 * Build the one canonical client route for a project. Project ids originate in
 * tenant data, so they must be treated as one opaque path segment.
 */
export function projectDetailPath(projectId: string): string {
  return `/project/${encodeURIComponent(projectId)}`;
}

/**
 * Convert the retired plural detail route to its canonical equivalent.
 * Wouter normally supplies a decoded parameter, while direct callers and
 * tests may supply the encoded URL segment; decoding once supports both
 * without allowing slashes or query characters to escape the id segment.
 */
export function legacyProjectRedirectPath(projectIdSegment: string, search = ""): string {
  let projectId = projectIdSegment;
  try {
    projectId = decodeURIComponent(projectIdSegment);
  } catch {
    // A malformed percent escape is still a valid opaque id once re-encoded.
  }

  const query = search.startsWith("?") ? search : "";
  return `${projectDetailPath(projectId)}${query}`;
}