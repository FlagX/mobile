package com.incyclist.app

import android.view.View
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FocusTargetTest {

    private fun box(left: Int, top: Int, width: Int, height: Int) = Bounds(left, top, left + width, top + height)

    private fun nearest(from: Bounds, direction: Int, vararg candidates: Pair<String, Bounds>) =
        FocusTarget.nearest(from, candidates.toList(), direction)

    @Test
    fun `moves to the next row of a list`() {
        val row = box(0, 200, 1000, 100)
        val rows = arrayOf("above" to box(0, 100, 1000, 100), "below" to box(0, 300, 1000, 100), "further" to box(0, 400, 1000, 100))

        assertEquals("above", nearest(row, View.FOCUS_UP, *rows))
        assertEquals("below", nearest(row, View.FOCUS_DOWN, *rows))
    }

    @Test
    fun `finds no target if nothing is on that side`() {
        val row = box(0, 200, 1000, 100)

        assertNull(nearest(row, View.FOCUS_DOWN, "above" to box(0, 100, 1000, 100)))
        assertNull(nearest(row, View.FOCUS_DOWN))
    }

    @Test
    fun `a row overlapping by rounding is not skipped`() {
        val row = box(0, 200, 1000, 100)

        assertEquals("next", nearest(row, View.FOCUS_DOWN, "next" to box(0, 298, 1000, 100), "after" to box(0, 398, 1000, 100)))
    }

    @Test
    fun `a view that overlaps more is not on that side`() {
        val button = box(100, 200, 200, 50)

        assertNull(nearest(button, View.FOCUS_DOWN, "ends lower" to box(100, 240, 200, 100)))
    }

    @Test
    fun `up from a wide row takes the button at the side before a tab further up`() {
        val filterBar = box(0, 200, 1000, 50)

        val target = nearest(filterBar, View.FOCUS_UP, "tab" to box(450, 0, 100, 50), "import" to box(850, 120, 150, 50))

        assertEquals("import", target)
    }

    @Test
    fun `down prefers a button below over a nearer link in the next column`() {
        val lastButton = box(0, 300, 200, 50)

        val target = nearest(lastButton, View.FOCUS_DOWN, "link" to box(400, 360, 200, 30), "close" to box(100, 500, 200, 50))

        assertEquals("close", target)
    }

    @Test
    fun `right stays level instead of going to a nearer link above`() {
        val button = box(0, 300, 200, 50)

        val target = nearest(button, View.FOCUS_RIGHT, "link above" to box(210, 200, 200, 30), "next column" to box(400, 310, 200, 50))

        assertEquals("next column", target)
    }

    @Test
    fun `left goes to the nearest view on the left`() {
        val button = box(600, 0, 100, 50)

        assertEquals("near", nearest(button, View.FOCUS_LEFT, "far" to box(0, 0, 100, 50), "near" to box(400, 0, 100, 50), "right" to box(800, 0, 100, 50)))
    }

    @Test
    fun `from a wide row to a row of buttons, takes the one where the row starts`() {
        val row = box(0, 100, 1000, 50)

        val target = nearest(row, View.FOCUS_DOWN, "second" to box(450, 200, 100, 50), "first" to box(0, 200, 100, 50))

        assertEquals("first", target)
    }

    @Test
    fun `with nothing level, weighs the distance against the sideways offset`() {
        val button = box(0, 0, 100, 50)

        val target = nearest(button, View.FOCUS_DOWN, "near, far to the side" to box(900, 60, 100, 50), "further down, beside" to box(120, 150, 100, 50))

        assertEquals("further down, beside", target)
    }
}
