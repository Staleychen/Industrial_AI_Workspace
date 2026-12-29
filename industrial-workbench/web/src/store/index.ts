import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux'
import { getStoredUserId } from '../api/client'

export interface SessionState {
  userId: string
  user: any | null
  bootstrap: any | null
  refreshTick: number
}

const initialState: SessionState = {
  userId: getStoredUserId(),
  user: null,
  bootstrap: null,
  refreshTick: 0
}

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<any | null>) {
      state.user = action.payload
      state.userId = action.payload?.id || ''
    },
    setUserId(state, action: PayloadAction<string>) {
      state.userId = action.payload
    },
    setBootstrap(state, action: PayloadAction<any>) {
      state.bootstrap = action.payload
      if (action.payload?.users && state.userId) {
        let u = action.payload.users.find((x: any) => x.id === state.userId)
        if (!u) {
          u = action.payload.users.find((x: any) => x.id === 'u_equip') || action.payload.users[0]
          state.userId = u?.id || ''
          state.user = u || null
        } else if (!state.user || state.user.id !== u.id) {
          state.user = u
        }
      }
    },
    bumpRefresh(state) {
      state.refreshTick += 1
    }
  }
})

export const { setUser, setUserId, setBootstrap, bumpRefresh } = sessionSlice.actions

export const store = configureStore({
  reducer: {
    session: sessionSlice.reducer
  }
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
export const useAppDispatch: () => AppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector
