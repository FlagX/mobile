import React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import { BluetoothIssueNotice } from './BluetoothIssueNotice'
import { MOCK_ISSUE_LOCATION, MOCK_ISSUE_OFF_IOS } from './BluetoothIssueNotice.mock'

describe('BluetoothIssueNotice', () => {
    it('names the reason, and its link asks for the action', () => {
        const onAction = jest.fn()
        const { getByText, getByLabelText } = render(<BluetoothIssueNotice issue={MOCK_ISSUE_LOCATION} onAction={onAction} />)

        expect(getByText('Turn on Location to find devices.')).toBeTruthy()
        fireEvent.press(getByLabelText('Open settings'))
        expect(onAction).toHaveBeenCalledWith('open-location-settings')
    })

    it('has no link if the app cannot solve it', () => {
        const { queryByRole } = render(<BluetoothIssueNotice issue={MOCK_ISSUE_OFF_IOS} onAction={jest.fn()} />)
        expect(queryByRole('link')).toBeNull()
    })
})
