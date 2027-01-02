package com.incyclist.app

import android.view.View
import kotlin.math.abs

/** A view's place in its window, in pixels. Not android.graphics.Rect, which unit tests can't use. */
internal data class Bounds(val left: Int, val top: Int, val right: Int, val bottom: Int) {
    val centerX get() = (left + right) shr 1
    val centerY get() = (top + bottom) shr 1
}

/** Picks the view a direction key moves the focus to. Without views, so it can be unit tested. */
internal object FocusTarget {

    private const val ROUNDING_PX = 2

    /**
     * The nearest candidate in the key's direction, among those entirely on that side of the focused
     * view. Android's own search weighs a sideways offset so heavily that from a row as wide as the
     * page, up went past a button just above it at the side ("Import Routes" above the filter bar)
     * to a tab in the middle of the top bar. And a view that only ends further in that direction
     * counted as being there: down from the last of three buttons went to a link in the column
     * next to them, not to the dialog's buttons, and right from that button went up to a link
     * above it instead of to the column next to it.
     *
     * Candidates level with the focused view (overlapping it across the direction) come first, the
     * nearest of them; otherwise the one Android's weighting picks.
     *
     * @param direction View.FOCUS_UP, FOCUS_DOWN, FOCUS_LEFT or FOCUS_RIGHT
     * @return null if there is no candidate entirely on that side
     */
    fun <T> nearest(from: Bounds, candidates: List<Pair<T, Bounds>>, direction: Int): T? {
        val onThatSide = candidates.filter { (_, b) -> distance(from, b, direction) >= 0 }

        val vertical = direction == View.FOCUS_UP || direction == View.FOCUS_DOWN
        // how far a view is off the focused one's line, and from where the focused view starts
        val offset = { b: Bounds -> if (vertical) abs(b.centerX - from.centerX) else abs(b.centerY - from.centerY) }
        val startOffset = { b: Bounds -> if (vertical) abs(b.left - from.left) else abs(b.top - from.top) }
        val level = onThatSide.filter { (_, b) ->
            if (vertical) b.left < from.right && b.right > from.left else b.top < from.bottom && b.bottom > from.top
        }
        val best = if (level.isNotEmpty()) {
            // of a row at the same distance, the one that starts nearest to where the focused view starts
            level.minWithOrNull(compareBy({ distance(from, it.second, direction) }, { startOffset(it.second) }, { offset(it.second) }))
        } else {
            // Android's FocusFinder weighting
            onThatSide.minByOrNull { (_, b) ->
                val d = distance(from, b, direction).toLong()
                13L * d * d + offset(b).toLong() * offset(b)
            }
        }
        return best?.first
    }

    // How far `to` is from `from` in the direction; negative if it isn't entirely on that side.
    // Rows without a gap can overlap by a pixel or two, as their positions are rounded to whole
    // pixels - such a row counts as next to the focused one, or the focus would skip it.
    private fun distance(from: Bounds, to: Bounds, direction: Int): Int {
        val gap = when (direction) {
            View.FOCUS_UP -> from.top - to.bottom
            View.FOCUS_DOWN -> to.top - from.bottom
            View.FOCUS_LEFT -> from.left - to.right
            else -> to.left - from.right
        }
        return if (gap in -ROUNDING_PX..-1) 0 else gap
    }
}
