"use client";
import { useEffect, useRef, useState } from "react";
import type { Channel } from "pusher-js";
import { api } from "@/lib/api";

export function useChatLive(
  thread: number,
  userId: number | null,
  name: string,
  refresh: () => Promise<void>,
) {
  const channel = useRef<Channel | null>(null),
    last = useRef(0);
  const [typing, setTyping] = useState("");
  useEffect(() => {
    let disposed = false,
      close: (() => void) | undefined,
      expiry: ReturnType<typeof setTimeout>;
    // Polling continues if the private channel is unavailable.
    void import("pusher-js")
      .then(({ default: Pusher }) => {
        if (disposed) return;
        const client = new Pusher("3a789dd62ccfbc4c92b2", {
          cluster: "mt1",
          wsHost: "ws.bilcode.id",
          wssPort: 443,
          forceTLS: true,
          enabledTransports: ["ws", "wss"],
          disableStats: true,
          channelAuthorization: {
            transport: "ajax",
            customHandler: (params, done) => {
              void api<{ auth: string }>(
                `/chat/threads/${thread}/socket`,
                "POST",
                { socketId: params.socketId },
              )
                .then((auth) => done(null, auth))
                .catch(() =>
                  done(new Error("Kanal chat tidak tersedia"), null),
                );
            },
          },
        });
        const room = client.subscribe("private-thread." + thread);
        channel.current = room;
        room.bind("MessageSent", refresh);
        room.bind("MessageUpdated", refresh);
        room.bind("client-typing", (v: { name?: string; userId?: number }) => {
          if (v?.userId === userId || typeof v?.name !== "string") return;
          setTyping(v.name);
          clearTimeout(expiry);
          expiry = setTimeout(() => setTyping(""), 3000);
        });
        close = () => {
          room.unbind_all();
          client.disconnect();
        };
      })
      .catch(() => {});
    return () => {
      disposed = true;
      clearTimeout(expiry);
      channel.current = null;
      close?.();
    };
  }, [thread, userId, refresh]);
  return {
    typing,
    whisper: () => {
      if (
        !userId ||
        !channel.current?.subscribed ||
        Date.now() - last.current < 2000
      )
        return;
      last.current = Date.now();
      channel.current.trigger("client-typing", { userId, name });
    },
  };
}
