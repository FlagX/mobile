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
    /** the button does nothing while a number field shows an error, e.g. Start (but not Cancel) */
    needsValidInput?: boolean
}