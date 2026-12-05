import { act, renderHook } from '@testing-library/react-native'
import { Dimensions, Keyboard, LayoutAnimation, Platform, TextInput } from 'react-native'
import { useKeyboardPan } from './useKeyboardPan'

// Pixel 9 Pro XL in landscape, roughly: 448dp tall, keyboard 270dp -> keyboard top at 178dp
const WINDOW_HEIGHT = 448
const KEYBOARD_HEIGHT = 270
const GAP = 12

type Listener = (e?: any) => void
type Field = { y: number, height: number }

describe('useKeyboardPan', () => {
    let listeners: Record<string, Listener>
    let focused: Field | null
    let result: { current: number }

    // The field is measured where it is drawn, i.e. moved up by the current pan
    const fieldInput = (field: Field) => ({
        measureInWindow: jest.fn((cb: (x: number, y: number, w: number, h: number) => void) =>
            cb(0, field.y - result.current, 100, field.height)),
    })
    let inputs: Map<Field, ReturnType<typeof fieldInput>>
    const focus = (field: Field | null) => {
        focused = field
        if (field && !inputs.has(field))
            inputs.set(field, fieldInput(field))
    }

    const showKeyboard = (height = KEYBOARD_HEIGHT) => act(() => {
        listeners.keyboardDidShow({ endCoordinates: { height, screenY: WINDOW_HEIGHT - height, width: 900, screenX: 0 } })
    })
    const hideKeyboard = () => act(() => { listeners.keyboardDidHide() })
    const keyboardTop = (height = KEYBOARD_HEIGHT) => WINDOW_HEIGHT - height

    const render = () => {
        const hook = renderHook(() => useKeyboardPan())
        result = hook.result
        return hook
    }

    beforeEach(() => {
        jest.useFakeTimers()
        listeners = {}
        focused = null
        inputs = new Map()
        jest.replaceProperty(Platform, 'OS', 'android')
        jest.spyOn(Platform, 'Version', 'get').mockReturnValue(36)
        jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: Listener) => {
            listeners[event] = cb
            return { remove: jest.fn() }
        }) as any)
        jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 998, height: WINDOW_HEIGHT, scale: 2.25, fontScale: 1 })
        jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockImplementation(() => (focused ? inputs.get(focused) : null) as any)
    })

    afterEach(() => {
        jest.restoreAllMocks()
        jest.useRealTimers()
    })

    test('is 0 while the keyboard is hidden', () => {
        render()
        expect(result.current).toBe(0)
    })

    test('moves a field the keyboard would cover just above it', () => {
        focus({ y: 180, height: 30 }) // bottom at 210dp, keyboard top at 178dp
        render()

        showKeyboard()

        expect(result.current).toBe(180 + 30 + GAP - keyboardTop())
    })

    test('does not move a field that is already above the keyboard', () => {
        focus({ y: 100, height: 30 })
        render()

        showKeyboard()

        expect(result.current).toBe(0)
    })

    // Below Android 11, keyboardDidShow is sent again whenever the keyboard's height changes, and
    // the field is then measured on the already moved dialog
    test('keyboard shown again with another height: corrects the current distance', () => {
        focus({ y: 180, height: 30 })
        render()

        showKeyboard()
        showKeyboard(KEYBOARD_HEIGHT + 20)

        expect(result.current).toBe(180 + 30 + GAP - keyboardTop(KEYBOARD_HEIGHT + 20))
    })

    test('focus moves to a lower field while the keyboard is shown: moves further up', () => {
        focus({ y: 150, height: 30 })
        render()
        showKeyboard()

        focus({ y: 220, height: 30 })
        act(() => { jest.advanceTimersByTime(250) })

        expect(result.current).toBe(220 + 30 + GAP - keyboardTop())
    })

    test('focus moves to a higher field while the keyboard is shown: moves back down', () => {
        focus({ y: 220, height: 30 })
        render()
        showKeyboard()

        focus({ y: 60, height: 30 })
        act(() => { jest.advanceTimersByTime(250) })

        expect(result.current).toBe(0)
    })

    test('goes back to 0 when the keyboard closes, and stops watching the focus', () => {
        focus({ y: 180, height: 30 })
        render()

        showKeyboard()
        hideKeyboard()
        focus({ y: 220, height: 30 })
        act(() => { jest.advanceTimersByTime(1000) })

        expect(result.current).toBe(0)
    })

    test('stays 0 if no text field has focus', () => {
        render()

        showKeyboard()

        expect(result.current).toBe(0)
    })

    test('does nothing below Android 11, where text is not edited in place', () => {
        jest.spyOn(Platform, 'Version', 'get').mockReturnValue(29)
        render()

        expect(Keyboard.addListener).not.toHaveBeenCalled()
    })

    test('does nothing on other platforms', () => {
        jest.replaceProperty(Platform, 'OS', 'web')
        render()

        expect(Keyboard.addListener).not.toHaveBeenCalled()
    })

    describe('iOS', () => {
        const DURATION = 250
        const willShow = () => {
            listeners.keyboardWillShow({ duration: DURATION, endCoordinates: { height: KEYBOARD_HEIGHT } })
        }

        beforeEach(() => {
            jest.replaceProperty(Platform, 'OS', 'ios')
            jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {})
        })

        test('moves a covered field above the keyboard, along with the keyboard', () => {
            focus({ y: 180, height: 30 })
            render()

            act(willShow)

            expect(result.current).toBe(180 + 30 + GAP - keyboardTop())
            expect(LayoutAnimation.configureNext).toHaveBeenCalledWith({ duration: DURATION, update: { duration: DURATION, type: 'keyboard' } })
        })

        test('events arriving before the content has moved do not add up', () => {
            focus({ y: 180, height: 30 })
            render()

            act(() => {
                willShow()
                willShow()
            })

            expect(result.current).toBe(180 + 30 + GAP - keyboardTop())
        })

        test('follows the focus to a lower and a higher field', () => {
            focus({ y: 150, height: 30 })
            render()
            act(willShow)

            focus({ y: 220, height: 30 })
            act(() => { jest.advanceTimersByTime(250) })
            expect(result.current).toBe(220 + 30 + GAP - keyboardTop())

            focus({ y: 60, height: 30 })
            act(() => { jest.advanceTimersByTime(250) })
            expect(result.current).toBe(0)
        })

        test('goes back to 0 when the keyboard is about to close', () => {
            focus({ y: 180, height: 30 })
            render()
            act(willShow)

            act(() => { listeners.keyboardWillHide({ duration: DURATION }) })

            expect(result.current).toBe(0)
            expect(LayoutAnimation.configureNext).toHaveBeenCalledTimes(2)
        })

        test('does not move or animate anything for a field above the keyboard', () => {
            focus({ y: 100, height: 30 })
            render()

            act(willShow)

            expect(result.current).toBe(0)
            expect(LayoutAnimation.configureNext).not.toHaveBeenCalled()
        })
    })
})
