type Service = {
  fetch(request: Request): Promise<Response>;
};

type Environment = {
  readonly ASSETS: Service;
};

export default {
  fetch(request: Request, environment: Environment): Promise<Response> | Response {
    const url = new URL(request.url);
    if (url.pathname === "/gpu") {
      url.pathname = "/gpu/";
      return Response.redirect(url, 308);
    }
    if (url.pathname === "/gpu/" || url.pathname.startsWith("/gpu/scenes/")) {
      url.pathname = "/index.html";
      return environment.ASSETS.fetch(new Request(url, request));
    }
    return environment.ASSETS.fetch(request);
  },
};
