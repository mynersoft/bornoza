"use client";

import { useEffect, useState } from "react";

export function useDocumentVisible() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(document.visibilityState !== "hidden");
    const onChange = () => {
      setVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
    };
  }, []);

  return visible;
}
