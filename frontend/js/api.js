/* AzTurizm API müştərisi.
 * Veb sayt ilə API eyni serverdədirsə əlavə heç nə lazım deyil.
 * Mobil tətbiqdə/ayrı hostinqdə: bu faylı yükləməzdən əvvəl  window.AZTURIZM_API_BASE = 'https://api.sizin-domen.az'  təyin edin.
 */
(function (global) {
  var TOKEN_KEY = 'azturizm_token';
  var BASE = global.AZTURIZM_API_BASE || '';
  var token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) {}

  function setToken(t) {
    token = t || null;
    try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }

  function ApiError(status, code, message, details) {
    this.name = 'ApiError'; this.status = status; this.code = code; this.message = message; this.details = details;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function request(method, path, body, opts) {
    opts = opts || {};
    var headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(BASE + path, {
      method: method, headers: headers, keepalive: !!opts.keepalive,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).catch(function () {
      throw new ApiError(0, 'NETWORK', 'Network error');
    }).then(function (res) {
      if (res.status === 204) return null;
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) {
          var e = (data && data.error) || {};
          if ((res.status === 401 && e.code === 'INVALID_TOKEN') || e.code === 'ACCOUNT_DISABLED') setToken(null); // köhnəlmiş/bloklanmış sessiya
          throw new ApiError(res.status, e.code || 'ERROR', e.message || res.statusText, e.details);
        }
        return data;
      });
    });
  }

  global.api = {
    ApiError: ApiError,
    setToken: setToken,
    hasToken: function () { return !!token; },
    get: function (p) { return request('GET', p); },
    post: function (p, b, o) { return request('POST', p, b === undefined ? {} : b, o); },
    patch: function (p, b) { return request('PATCH', p, b); },
    del: function (p) { return request('DELETE', p); }
  };
})(window);
