export interface ButtonBarProps {
    buttons: Array<ButtonProps>
}

export interface ButtonProps {
    id?: string
    label: string
    primary?: boolean
    attention?: boolean
    onClick: () => void
    disabled?: boolean
    /** On a TV (Android TV, Fire TV), the button gets the focus when it is shown, so the remote
     * starts there - for the main action of a menu or dialog. No effect on phones and tablets. */
    preferredFocus?: boolean
    /** false: a TV remote passes over the button, e.g. while something covers it */
    focusable?: boolean
    /** with a TV remote, the view that down leads to, as its tag (findNodeHandle). Unset: the nearest one below */
    nextFocusDown?: number
    /** the button does nothing while a number field shows an error, e.g. Start (but not Cancel) */
    needsValidInput?: boolean
}