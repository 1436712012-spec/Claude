// 路径: miniprogram/utils/request.ts
const BASE_URL_MAP: Record<string, string> = {
  develop: 'https://dev-api.example.com',
  trial: 'https://test-api.example.com',
  release: 'https://api.example.com',
};
const BASE_URL = BASE_URL_MAP[wx.getAccountInfoSync().miniProgram.envVersion];
const TOKEN_KEY = 'token';

interface ApiResp<T> { code: number; message: string; data: T }

export interface RequestError extends Error { status: number; code?: number }

export interface RequestOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: WechatMiniprogram.IAnyObject;
  header?: WechatMiniprogram.IAnyObject;
  timeout?: number;
  auth?: boolean; // 是否需要登录态，默认 true
}

// 不用 class 继承 Error：降级编译到 ES5 时 instanceof 可能失效
function createError(status: number, message: string, code?: number): RequestError {
  return Object.assign(new Error(message), { status, code });
}

let loginTask: Promise<string> | null = null;

/** 静默登录：并发请求共享同一个登录过程，只换一次 token */
function silentLogin(): Promise<string> {
  if (!loginTask) {
    loginTask = (async () => {
      const { code } = await wx.login();
      const { token } = await rawRequest<{ token: string }>({
        url: '/auth/wx-login', method: 'POST', data: { code }, auth: false,
      });
      wx.setStorageSync(TOKEN_KEY, token);
      return token;
    })().finally(() => { loginTask = null; });
  }
  return loginTask;
}

function rawRequest<T>(opts: RequestOptions): Promise<T> {
  const { url, method = 'GET', data, header, timeout = 15000, auth = true } = opts;
  const token: string = wx.getStorageSync(TOKEN_KEY);
  return new Promise<T>((resolve, reject) => {
    wx.request({
      url: BASE_URL + url,
      method,
      data,
      timeout,
      header: {
        'Content-Type': 'application/json',
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...header,
      },
      success: (res) => {
        if (res.statusCode === 401) return reject(createError(401, '登录已失效'));
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(createError(res.statusCode, '服务繁忙，请稍后再试'));
        }
        const body = res.data as ApiResp<T>;
        if (body.code !== 0) return reject(createError(res.statusCode, body.message || '操作失败', body.code));
        resolve(body.data);
      },
      fail: (err) => {
        reject(createError(-1, err.errMsg.includes('timeout') ? '网络超时，请重试' : '网络异常，请检查网络'));
      },
    });
  });
}

export async function request<T>(opts: RequestOptions): Promise<T> {
  const needAuth = opts.auth !== false;
  if (needAuth && !wx.getStorageSync(TOKEN_KEY)) await silentLogin();
  const usedToken: string = wx.getStorageSync(TOKEN_KEY);
  try {
    return await rawRequest<T>(opts);
  } catch (e) {
    if (!needAuth || (e as RequestError).status !== 401) throw e;
    // token 过期：若其他请求已换过新 token 则直接重放，否则重新静默登录；原请求只重放一次
    if (wx.getStorageSync(TOKEN_KEY) === usedToken) {
      wx.removeStorageSync(TOKEN_KEY);
      await silentLogin();
    }
    return rawRequest<T>(opts);
  }
}
