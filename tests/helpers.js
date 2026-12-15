function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = String(value);
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    end(body) {
      if (body !== undefined) this.body = body;
      return this;
    }
  };
}

function request(method, url, headers) {
  return { method, url, headers: headers || {} };
}

function installFetch(responder) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    calls.push(url);
    return responder(url);
  };
  return {
    calls,
    restore() {
      globalThis.fetch = original;
    }
  };
}

module.exports = { mockResponse, request, installFetch };
