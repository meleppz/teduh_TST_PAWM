import { ApiError, createApiClient, describeError, NetworkError } from '@/services/api';

const api = createApiClient('https://teduh.test/api', { timeoutMs: 50 });
const reply = (status: number, body?: unknown) =>
  jest.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('ApiService', () => {
  it('masuk: mengirim JSON ke alamat yang benar', async () => {
    globalThis.fetch = reply(200, { token: 't', user: {} });
    await expect(api.login('a@b.id', 'x')).resolves.toMatchObject({ token: 't' });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://teduh.test/api/auth/login',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'a@b.id', password: 'x' }) }),
    );
  });

  it('endpoint terlindungi membawa token Bearer, jawaban 204 tidak dibaca', async () => {
    globalThis.fetch = reply(204);
    await expect(api.deleteAccount('abc')).resolves.toBeUndefined();
    expect(jest.mocked(globalThis.fetch).mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer abc' });
  });

  it('galat server menjadi ApiError dengan kode', async () => {
    globalThis.fetch = reply(409, { error: { code: 'EMAIL_TAKEN', message: 'Email ini sudah terdaftar.' } });
    await expect(api.register('a@b.id', 'x', '')).rejects.toMatchObject({ status: 409, code: 'EMAIL_TAKEN' });
  });

  it('tanpa jaringan: NetworkError OFFLINE', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await expect(api.me('t')).rejects.toMatchObject({ code: 'OFFLINE' });
  });

  it('server tidak menjawab: TIMEOUT', async () => {
    globalThis.fetch = jest.fn(
      (_url, init) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    ) as typeof fetch;
    await expect(api.me('t')).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('alamat server kosong: NOT_CONFIGURED', async () => {
    await expect(createApiClient('').me('t')).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });

  it.each([
    [new NetworkError('OFFLINE', ''), 'Tidak bisa terhubung'],
    [new ApiError(401, 'X', ''), 'Email atau kata sandi salah'],
    [new ApiError(429, 'X', ''), 'Terlalu sering'],
    [new ApiError(503, 'X', ''), 'Server sedang bermasalah'],
    [new Error('aneh'), 'Terjadi kesalahan'],
  ])('pesan untuk pengguna: %s', (error, message) => {
    expect(describeError(error).message).toContain(message);
  });

  it('galat validasi dipetakan ke isian form', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', '', [{ field: 'email', message: 'Email salah.' }]);
    expect(describeError(error).fields).toEqual({ email: 'Email salah.' });
  });
});
