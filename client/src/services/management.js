// Explicit resource allowlist: callers never supply arbitrary API paths.
const encode = value => {
  if (typeof value !== 'string' || !value.trim()) throw Error('Resource identifier is required.')
  return encodeURIComponent(value)
}
export function managementPath(role, resource, courseId, itemId) {
  let path
  if (role === 'Teacher' && resource === 'topics') path = `/api/courses/${encode(courseId)}/topics`
  else if (role === 'Admin' && ['users', 'courses'].includes(resource)) path = `/api/admin/${resource}`
  else if (role === 'Admin' && ['topics', 'memberships'].includes(resource)) path = `/api/admin/courses/${encode(courseId)}/${resource}`
  else throw Error('Management access unavailable for this role.')
  return itemId == null ? path : `${path}/${encode(itemId)}`
}
export function managementPage(response) {
  if (!Array.isArray(response?.data?.items) || !(response.page?.nextCursor === null || typeof response.page?.nextCursor === 'string')) throw Error('Invalid management response.')
  return { items: response.data.items, nextCursor: response.page.nextCursor }
}
