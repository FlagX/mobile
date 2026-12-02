import { act, renderHook } from '@testing-library/react-native'
import { Dimensions, Keyboard, Platform, TextInput } from 'react-native'
import { useKeyboardPan } from './useKeyboardPan'

// Pixel 9 Pro XL in landscape, roughly: 448dp tall, keyboard 270dp -> keyboard top at 178dp
const WINDOW_HEIGHT = 448
const KEYBOARD_HEIGHT = 270

type Listener = (e?: any) => void

describe('useKeyboardPan', () => {
    let listeners: Record<string, Listener>
    let focusedInput: { measureInWindow: jest.Mock } | null

    const givenFocusedField = (y: number, height: number) => {
        focusedInput = {
            measureInWindow: jest.fn((cb: (x: number, y: number, w: number, h: number) => void) => cb(0, y, 100, height)),
        }
    }
    const showKeyboard = () => act(() => {
        listeners.keyboardDidShow({ endCoordinates: { height: KEYBOARD_HEIGHT, screenY: WINDOW_HEIGHT - KEYBOARD_HEIGHT, width: 900, screenX: 0 } })
    })
    const hideKeyboard = () => act(() => { listeners.keyboardDidHide() })

    beforeEach(() => {
        listeners = {}
        focusedInput = null
        jest.replaceProperty(Platform, 'OS', 'android')
        jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: Listener) => {
            listeners[event] = cb
            return { remove: jest.fn() }
        }) as any)
        jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 998, height: WINDOW_HEIGHT, scale: 2.25, fontScale: 1 })
        jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockImplementation(() => focusedInput as any)
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    test('is 0 while the keyboard is hidden', () => {
        const { result } = renderHook(() => useKeyboardPan())
        expect(result.current).toBe(0)
    })

    test('moves a field the keyboard would cover just above it', () => {
        givenFocusedField(180, 30) // bottom at 210dp, keyboard top at 178dp
        const { result } = renderHook(() => useKeyboardPan())

        showKeyboard()

        expect(result.current).toBe(180 + 30 + 12 - (WINDOW_HEIGHT - KEYBOARD_HEIGHT))
    })

    test('does not move a field that is already above the keyboard', () => {
        givenFocusedField(100, 30)
        const { result } = renderHook(() => useKeyboardPan())

        showKeyboard()

        expect(result.current).toBe(0)
    })

    test('goes back to 0 when the keyboard closes', () => {
        givenFocusedField(180, 30)
        const { result } = renderHook(() => useKeyboardPan())

        showKeyboard()
        hideKeyboard()

        expect(result.current).toBe(0)
    })

    test('stays 0 if no text field has focus', () => {
        const { result } = renderHook(() => useKeyboardPan())

        showKeyboard()

        expect(result.current).toBe(0)
    })

    test('does nothing on iOS', () => {
        jest.replaceProperty(Platform, 'OS', 'ios')
        renderHook(() => useKeyboardPan())

        expect(Keyboard.addListener).not.toHaveBeenCalled()
    })
})
