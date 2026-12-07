"use client";

import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { ThemeProvider } from "./ThemeContext";
import { AuthProvider } from "./AuthContext";
import { DailySyncProvider } from "./DailySyncProvider";
import { CallSessionProvider } from "./CallSessionContext";

export function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <DailySyncProvider>
            <CallSessionProvider>{children}</CallSessionProvider>
          </DailySyncProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
