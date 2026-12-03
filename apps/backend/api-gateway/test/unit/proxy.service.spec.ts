import { createProxyMiddleware } from 'http-proxy-middleware';
import { getHeaders, HEADERS_PROXY_CONFIG } from '../../src/config/headers.proxy.config';
import { ProxyService } from '../../src/proxy/proxy.service';
import { RequestTraceMiddleware } from '../../src/proxy/request-trace.middleware';

jest.mock('uuid', () => ({ v4: () => '11111111-2222-4333-8444-555555555555' }));
jest.mock('http-proxy-middleware', () => ({ createProxyMiddleware: jest.fn(() => 'middleware') }));

const ROUTE = { prefix: '/v1/clients', target: 'http://localhost:3002' };

/** Opciones con que ProxyService configuró http-proxy-middleware. */
function proxyOptions() {
  new ProxyService().getProxyMiddleware(ROUTE);
  const calls = (createProxyMiddleware as jest.Mock).mock.calls;
  return calls[calls.length - 1][0];
}

describe('ProxyService (gateway)', () => {
  beforeEach(() => (createProxyMiddleware as jest.Mock).mockClear());

  it('registra una ruta por cada microservicio', () => {
    const prefixes = new ProxyService().getRoutes().map((route) => route.prefix);

    expect(prefixes).toHaveLength(7);
    expect(new Set(prefixes).size).toBe(7);
  });

  it('crea el proxy hacia el servicio destino con el origen y la IP del cliente reenviados', () => {
    const options = proxyOptions();

    expect(options).toMatchObject({ target: ROUTE.target, changeOrigin: true, xfwd: true });
  });

  describe('proxyReq: cabeceras y cuerpo', () => {
    const request = (headers: Record<string, string>, body?: unknown) => ({ headers, body }) as never;
    const proxyReq = () => ({ setHeader: jest.fn(), write: jest.fn() });

    it('reenvía solo las cabeceras de identidad y traza que existen en la petición', () => {
      const out = proxyReq();

      proxyOptions().on.proxyReq(out, request({ 'x-user-id': 'u-1', 'x-user-role': 'admin', cookie: 'no-se-reenvia' }));

      expect(out.setHeader).toHaveBeenCalledWith('x-user-id', 'u-1');
      expect(out.setHeader).toHaveBeenCalledWith('x-user-role', 'admin');
      expect(out.setHeader).not.toHaveBeenCalledWith('cookie', expect.anything());
      expect(out.setHeader).toHaveBeenCalledTimes(2);
    });

    it('vuelve a escribir el cuerpo que Express ya parseó (para que POST/PATCH no se queden colgados)', () => {
      const out = proxyReq();
      const body = { rut: '12.345.678-5' };

      proxyOptions().on.proxyReq(out, request({}, body));

      const json = JSON.stringify(body);
      expect(out.setHeader).toHaveBeenCalledWith('Content-Type', 'application/json');
      expect(out.setHeader).toHaveBeenCalledWith('Content-Length', Buffer.byteLength(json));
      expect(out.write).toHaveBeenCalledWith(json);
    });

    it('no escribe nada si la petición no trae cuerpo', () => {
      const out = proxyReq();

      proxyOptions().on.proxyReq(out, request({}, {}));
      proxyOptions().on.proxyReq(out, request({}));

      expect(out.write).not.toHaveBeenCalled();
    });
  });

  describe('error: servicio caído o sin respuesta', () => {
    const run = (err: { code?: string }, req: object) => {
      const json = jest.fn();
      const res = { status: jest.fn().mockReturnValue({ json }) };
      proxyOptions().on.error(err, req, res);
      return { status: res.status, body: json.mock.calls[0][0] };
    };

    it('responde 502 BAD_GATEWAY si el servicio no está disponible', () => {
      const { status, body } = run(
        { code: 'ECONNREFUSED' },
        { originalUrl: '/v1/clients', headers: { [HEADERS_PROXY_CONFIG.requestId]: 'req-1' } },
      );

      expect(status).toHaveBeenCalledWith(502);
      expect(body).toMatchObject({ statusCode: 502, error: 'BAD_GATEWAY', path: '/v1/clients', requestId: 'req-1' });
      expect(body.message).toContain(ROUTE.target);
    });

    it('responde 504 GATEWAY_TIMEOUT si se agota el tiempo de espera', () => {
      const { status, body } = run({ code: 'ETIMEDOUT' }, { url: '/v1/clients', headers: {} });

      expect(status).toHaveBeenCalledWith(504);
      expect(body).toMatchObject({ statusCode: 504, error: 'GATEWAY_TIMEOUT', path: '/v1/clients', requestId: 'unknown' });
    });
  });
});

describe('getHeaders', () => {
  it('sin argumento entrega todas las cabeceras que el gateway reenvía', () => {
    expect(getHeaders()).toEqual(Object.values(HEADERS_PROXY_CONFIG));
  });
});

describe('RequestTraceMiddleware', () => {
  const run = (headers: Record<string, string>) => {
    const req = { headers } as never;
    const res = { setHeader: jest.fn() };
    const next = jest.fn();
    new RequestTraceMiddleware().use(req, res as never, next);
    return { req: req as { headers: Record<string, string> }, res, next };
  };

  it('conserva el x-request-id que ya viene en la petición y lo devuelve en la respuesta', () => {
    const { req, res, next } = run({ 'x-request-id': 'trace-123' });

    expect(req.headers['x-request-id']).toBe('trace-123');
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', 'trace-123');
    expect(next).toHaveBeenCalled();
  });

  it('genera un UUID v4 si la petición no trae x-request-id', () => {
    const { req, res } = run({});

    expect(req.headers['x-request-id']).toBe('11111111-2222-4333-8444-555555555555');
    expect(req.headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', req.headers['x-request-id']);
  });
});
