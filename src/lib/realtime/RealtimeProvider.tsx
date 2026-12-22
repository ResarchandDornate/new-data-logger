"use client";

import { useEffect } from "react";
import { socket } from "./socket";
import { clearLive, pushLive } from "./store";

/** Opens the Hopewind socket for the signed-in session and routes pushes into the live store. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const off = socket.onDevices(pushLive);
    socket.start();
    return () => {
      off();
      socket.stop();
      clearLive();
    };
  }, []);
  return <>{children}</>;
}
