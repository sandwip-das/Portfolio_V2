"use client";

import React, { useEffect } from "react";
import { Provider } from "react-redux";
import { AuthGateModal } from "@/components/auth/AuthGateModal";
import { hydrateSessionUser, store, useAppDispatch } from "@/store/store";

function SessionBootstrapper({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    void hydrateSessionUser(dispatch);
  }, [dispatch]);

  return (
    <>
      {children}
      <AuthGateModal />
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <SessionBootstrapper>{children}</SessionBootstrapper>
    </Provider>
  );
}
