import {
  ApiError,
  apiRequest,
  fetchAuthorizedBlobUrl,
  getBackendBaseUrl,
  getIdToken,
} from "./apiClient";

export async function api(path, options = {}) {
  return apiRequest(path, options);
}

export {
  ApiError,
  apiRequest,
  fetchAuthorizedBlobUrl,
  getBackendBaseUrl,
  getIdToken,
};
