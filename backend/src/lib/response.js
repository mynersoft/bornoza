// One response format everywhere: { success, data, error }
export function ok(data = null, status = 200, headers = undefined) {
  return Response.json(
    { success: true, data, error: null },
    headers ? { status, headers } : { status }
  );
}

export function fail(status, code, message, headers = undefined) {
  return Response.json(
    { success: false, data: null, error: { code, message } },
    headers ? { status, headers } : { status }
  );
}
