import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux'

export interface SessionState {
  user: any | null
  bootstrap: any | null
  refreshTick: number
}

const initialState: SessionState = {
  user: null,
  bootstrap: null,
  refreshTick: 0
}

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<any | null>) {
      state.user = action.payload || null
    },
    setBootstrap(state, action: PayloadAction<any>) {
      state.bootstrap = action.payload
      if (action.payload?.authenticated && action.payload?.me) {
        state.user = action.payload.me
      } else if (action.payload && action.payload.authenticated === false) {
        state.user = null
      }
    },
    bumpRefresh(state) {
      state.refreshTick += 1
    }
  }
})

export const { setUser, setBootstrap, bumpRefresh } = sessionSlice.actions

export const store = configureStore({
  reducer: {
    session: sessionSlice.reducer
  }
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
export const useAppDispatch: () => AppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector
