import { Schema } from "effect";

const Reply = Schema.Struct({
  id: Schema.optional(Schema.Int),
  result: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.Struct({ message: Schema.String })),
});

interface ProtocolParameters {
  readonly targetId?: string;
  readonly flatten?: boolean;
  readonly type?: string;
  readonly key?: string;
  readonly code?: string;
  readonly windowsVirtualKeyCode?: number;
  readonly nativeVirtualKeyCode?: number;
  readonly modifiers?: number;
  readonly x?: number;
  readonly y?: number;
  readonly button?: string;
  readonly clickCount?: number;
  readonly text?: string;
}

interface ProtocolMessage {
  id: number;
  method: string;
  params: ProtocolParameters;
  sessionId?: string;
}

export function browserSession(session: string) {
  return async (...args: ReadonlyArray<string>) => {
    const child = Bun.spawn(["agent-browser", "--session", session, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const [output, error, exit] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (exit !== 0) {
      throw new Error(`${args[0]} failed: ${output}\n${error}`);
    }
    return output.trim();
  };
}

export async function nativeInput(endpoint: string, origin: string) {
  const socket = new WebSocket(endpoint);
  const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  let nextId = 0;
  socket.addEventListener("message", (event) => {
    const reply = Schema.decodeUnknownSync(Schema.fromJsonString(Reply))(event.data);
    if (reply.id === undefined) {
      return;
    }
    const request = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.error) {
      request?.reject(new Error(reply.error.message));
    } else {
      request?.resolve(reply.result);
    }
  });
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener(
      "error",
      () => reject(new Error("Cannot connect to verification browser")),
      { once: true },
    );
  });
  function send(method: string, params: ProtocolParameters, sessionId?: string) {
    return new Promise<unknown>((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      const message: ProtocolMessage = { id, method, params };
      if (sessionId) {
        message.sessionId = sessionId;
      }
      socket.send(JSON.stringify(message));
    });
  }
  const Targets = Schema.Struct({
    targetInfos: Schema.Array(
      Schema.Struct({ targetId: Schema.String, type: Schema.String, url: Schema.String }),
    ),
  });
  const targets = Schema.decodeUnknownSync(Targets)(await send("Target.getTargets", {}));
  const page = targets.targetInfos.find(
    (target) => target.type === "page" && target.url.startsWith(`${origin}/play`),
  );
  if (!page) {
    throw new Error("Verification page not found");
  }
  const attached = Schema.decodeUnknownSync(Schema.Struct({ sessionId: Schema.String }))(
    await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }),
  );
  const input = (method: string, params: ProtocolParameters) =>
    send(method, params, attached.sessionId);
  return {
    modifier(key: string, keyCode: number, pressed: boolean, modifiers: number) {
      return input("Input.dispatchKeyEvent", {
        type: pressed ? "keyDown" : "keyUp",
        key,
        windowsVirtualKeyCode: keyCode,
        nativeVirtualKeyCode: keyCode,
        modifiers,
      });
    },
    async key(key: string, keyCode: number, modifiers = 0) {
      for (const type of ["keyDown", "keyUp"]) {
        await input("Input.dispatchKeyEvent", {
          type,
          key,
          code: key,
          windowsVirtualKeyCode: keyCode,
          nativeVirtualKeyCode: keyCode,
          modifiers,
        });
      }
    },
    async click(x: number, y: number, modifiers = 0) {
      await input("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers });
      for (const type of ["mousePressed", "mouseReleased"]) {
        await input("Input.dispatchMouseEvent", {
          type,
          x,
          y,
          button: "left",
          clickCount: 1,
          modifiers,
        });
      }
    },
    move: (x: number, y: number, modifiers = 0) =>
      input("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers }),
    text: (text: string) => input("Input.insertText", { text }),
    close() {
      socket.close();
      for (const request of pending.values()) {
        request.reject(new Error("Verification connection closed"));
      }
      pending.clear();
    },
  };
}
