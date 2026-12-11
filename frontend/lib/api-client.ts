export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...rest,
    headers: {
      ...(rest.body && !(rest.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    const message =
      typeof errPayload?.message === 'string'
        ? errPayload.message
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

export function uploadFileWithProgress<T>(params: {
  path: string;
  token: string;
  file: File;
  title?: string;
  onProgress: (percent: number) => void;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${getApiBaseUrl()}${params.path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${params.token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        params.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText) as T);
      } else {
        try {
          const body = JSON.parse(xhr.responseText) as { message?: string };
          reject(new ApiError(xhr.status, body.message ?? `Upload failed (${xhr.status})`));
        } catch {
          reject(new ApiError(xhr.status, `Upload failed (${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => reject(new ApiError(0, 'Network error during file upload'));

    const formData = new FormData();
    formData.append('file', params.file);
    if (params.title) formData.append('title', params.title);
    xhr.send(formData);
  });
}
