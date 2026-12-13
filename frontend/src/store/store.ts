"use client";

import { configureStore, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { TypedUseSelectorHook, useDispatch, useSelector } from "react-redux";
import { apiRequest } from "@/lib/clientApi";
import type { UserDTO } from "@/lib/types";

interface AuthState {
  user: UserDTO | null;
  checked: boolean;
  authModalOpen: boolean;
}

const authSlice = createSlice({
  name: "auth",
  initialState: { user: null, checked: false, authModalOpen: false } as AuthState,
  reducers: {
    setUser(state, action: PayloadAction<UserDTO | null>) {
      state.user = action.payload;
      state.checked = true;
    },
    setAuthModalOpen(state, action: PayloadAction<boolean>) {
      state.authModalOpen = action.payload;
    },
  },
});

interface ScopedThemeState {
  blog: "dark" | "light";
  lms: "dark" | "light";
  admin: "dark" | "light";
}

const themeSlice = createSlice({
  name: "theme",
  initialState: { blog: "dark", lms: "dark", admin: "dark" } as ScopedThemeState,
  reducers: {
    setScopedTheme(state, action: PayloadAction<{ scope: "blog" | "lms" | "admin"; mode: "dark" | "light" }>) {
      state[action.payload.scope] = action.payload.mode;
    },
  },
});

interface CommerceCountersState {
  wishlistCount: number;
  cartCount: number;
}

const commerceSlice = createSlice({
  name: "commerce",
  initialState: { wishlistCount: 0, cartCount: 0 } as CommerceCountersState,
  reducers: {
    setCounts(state, action: PayloadAction<{ wishlistCount?: number; cartCount?: number }>) {
      if (action.payload.wishlistCount !== undefined) state.wishlistCount = action.payload.wishlistCount;
      if (action.payload.cartCount !== undefined) state.cartCount = action.payload.cartCount;
    },
  },
});

export const { setUser, setAuthModalOpen } = authSlice.actions;
export const { setScopedTheme } = themeSlice.actions;
export const { setCounts } = commerceSlice.actions;

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
    theme: themeSlice.reducer,
    commerce: commerceSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch: () => AppDispatch = useDispatch;
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

export async function hydrateSessionUser(dispatch: AppDispatch): Promise<UserDTO | null> {
  const res = await apiRequest<UserDTO>("/api/v1/auth/me/");
  if (res.ok && res.data?.email) {
    dispatch(setUser(res.data));
    return res.data;
  }
  dispatch(setUser(null));
  return null;
}
