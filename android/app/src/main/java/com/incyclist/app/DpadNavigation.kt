package com.incyclist.app

import android.app.Activity
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.CompoundButton
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import com.facebook.react.uimanager.PixelUtil
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.uimanager.ReactPointerEventsView
import com.facebook.react.views.modal.ReactModalHostView
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.abs

/**
 * DpadNavigation - makes the app usable with a TV remote or a D-pad (Android TV, Google TV, Fire
 * TV). MainActivity attaches it on a TV only. React Native moves the focus between touchables with
 * the D-pad and OK presses the focused one, but:
 *
 * - it draws no focus state, so a remote moves an invisible focus. A ring is drawn around the
 *   focused view, set as its foreground; the previous foreground is restored when the focus moves
 *   on. Only outside touch mode: Android gives views the focus by key navigation then, and the
 *   first touch (a TV with a mouse or touchpad remote) switches back to touch mode, which removes
 *   the ring.
 * - React Native's ScrollView doesn't scroll a focused view into sight; it is asked to here. A
 *   ScrollView that gets the focus itself passes it on to its first view (moveIntoScrollView).
 *   Up/down scroll a list to its rows out of view before leaving it (scrollToHiddenViews).
 * - the direction keys move the focus to the next view in that direction before a ScrollView or a
 *   single-line text field handles them: a ScrollView only searched inside itself, and a text field
 *   kept the focus (left/right still move its cursor, and leave it at the start / end of the text).
 *   The keys go to the nearest view in their direction (see search).
 * - the video player of a ride and maps take the focus and keep the D-pad keys for themselves, so
 *   the focus could not get past them. They are taken out of the focus order when they get it, and
 *   the focus moves on to the next view in the same direction.
 * - closing the on-screen keyboard took the focus off the text field: Fire TV's keyboard reports
 *   it as done, and React Native then clears the focus (submitBehavior blurAndSubmit). On Android
 *   9 and older, the focus jumps to the window's first focusable view. A text field that loses the
 *   focus without a key pressed on it (as moving on with the D-pad does) gets it back.
 *
 * - onLongPress only knows touches: holding OK performs the focused view's 'longpress' accessibility
 *   action instead (the lists' rows offer Delete with it, useLongPressDelete).
 *
 * Every Modal is a Dialog with a window of its own, and every window has its own focus. This
 * follows the focus in the activity's window and in the window of every shown Modal: when a window
 * loses the window focus or is closed, a Modal has probably got it, so the view trees are searched
 * for ReactModalHostViews, and their dialogs' windows are observed as well - repeatedly, until the
 * window with the window focus is found (findFocusedWindow).
 */
class DpadNavigation(private val activity: Activity) {

    // decor views of the windows that are observed (weak: a dismissed dialog's window goes away)
    private val observedRoots = WeakHashMap<View, Boolean>()

    private var highlighted: WeakReference<View>? = null
    private var previousForeground: Drawable? = null

    private val focusListener = ViewTreeObserver.OnGlobalFocusChangeListener { oldFocus, newFocus -> onFocus(oldFocus, newFocus) }

    // A view that requests the focus while it is being attached - a new page's focused element
    // (hasTVPreferredFocus) - gets it without a focus change being reported, and possibly after
    // the last layout. So it is checked before every frame: finding the focused view only follows
    // the chain of focused children, which is cheap. Only in the window that has the window focus:
    // the window below a Modal keeps a focused view of its own.
    private fun preDrawListener(root: View) = ViewTreeObserver.OnPreDrawListener {
        checkFocus(root)
        true
    }

    // Also when a window gets the window focus back: closing a Modal changes nothing in the window
    // below it, so there may be no next frame that would draw the ring there.
    private fun checkFocus(root: View) {
        val focused = if (root.hasWindowFocus()) root.findFocus() else null
        if (focused != null && focused !== highlighted?.get() && !focused.isInTouchMode) {
            onFocus(null, focused)
        }
    }

    private val touchModeListener = ViewTreeObserver.OnTouchModeChangeListener { inTouchMode ->
        if (inTouchMode) clearHighlight()
    }

    // the text field a key was last pressed on, and when
    private var keyedTextField: WeakReference<View>? = null
    private var keyedTextFieldAt = 0L

    // set while a text field gets its focus back (restoreFocusIfLostWithoutKey)
    private var restoringFocus = false

    private val keyListener = View.OnKeyListener { view, keyCode, event ->
        if (view is EditText) {
            keyedTextField = WeakReference(view)
            keyedTextFieldAt = SystemClock.uptimeMillis()
        }
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER) longPress(view, event)
        else moveFocus(view, keyCode, event)
    }

    // OK is held and has performed a long press: nothing more happens until it is released
    private var longPressed = false

    /** @return whether the key is used up; if not, releasing OK presses the view as usual */
    private fun longPress(view: View, event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_UP) return longPressed.also { longPressed = false }
        if (event.repeatCount == 0) longPressed = false
        if (longPressed) return true
        if (event.repeatCount != 1 || view is EditText) return false
        // React Native's delegate crashes on an action of a view without a role
        if (view.getTag(com.facebook.react.R.id.accessibility_role) == null) return false

        // React Native only knows a view's accessibility actions once its node info was asked for
        view.createAccessibilityNodeInfo()
        longPressed = view.performAccessibilityAction(AccessibilityNodeInfo.ACTION_LONG_CLICK, null)
        if (longPressed) view.isPressed = false
        return longPressed
    }

    fun attach() {
        observe(activity.window.decorView)
    }

    private fun observe(root: View) {
        if (observedRoots.containsKey(root)) return
        val observer = root.viewTreeObserver
        if (!observer.isAlive) return

        observedRoots[root] = true
        observer.addOnGlobalFocusChangeListener(focusListener)
        observer.addOnTouchModeChangeListener(touchModeListener)
        observer.addOnPreDrawListener(preDrawListener(root))
        observer.addOnWindowFocusChangeListener { hasFocus ->
            if (hasFocus) checkFocus(root) else findFocusedWindow()
        }
        root.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) = Unit
            override fun onViewDetachedFromWindow(v: View) {
                // its listeners are gone with the window
                v.removeOnAttachStateChangeListener(this)
                observedRoots.remove(v)
                findFocusedWindow()
            }
        })
        // the window may already have a focused view (a dialog focuses its first view when shown)
        root.findFocus()?.let { onFocus(null, it) }
    }

    private val handler = Handler(Looper.getMainLooper())
    private val findFocusedWindowAgain = Runnable { findFocusedWindow() }

    /**
     * Searching once isn't enough: when a Modal is closed and the next one opens right away (the
     * route's dialog, then the ride's start dialog), the activity's window never gets the window
     * focus in between, and the new dialog isn't shown yet when the old one goes. It was not
     * observed then, and the focus moved in it without being visible.
     */
    private fun findFocusedWindow() {
        handler.removeCallbacks(findFocusedWindowAgain)
        val main = activity.window.decorView
        observeModals(main)
        if (observedRoots.keys.any { it.hasWindowFocus() }) return
        // in the background no window has it; the activity's window or a Modal gets it on return
        if (activity.isDestroyed || !main.isShown || main.windowVisibility != View.VISIBLE) return
        handler.postDelayed(findFocusedWindowAgain, FIND_WINDOW_INTERVAL)
    }

    private fun observeModals(view: View) {
        if (view is ReactModalHostView) {
            view.dialog?.takeIf { it.isShowing }?.window?.decorView?.let { decor ->
                observe(decor)
                observeModals(decor)
            }
        }
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) observeModals(view.getChildAt(i))
        }
    }

    private fun onFocus(oldFocus: View?, view: View?) {
        // the view that had the focus: a text field whose focus is cleared reports no change, the
        // new focus is then only found before the next frame (preDrawListener)
        val previous = oldFocus ?: highlighted?.get()
        clearHighlight()
        if (!restoringFocus && previous is EditText && previous !== view && previous.rootView === (view?.rootView ?: previous.rootView)) {
            restoreFocusIfLostWithoutKey(previous)
        }
        if (view == null || view.isInTouchMode) return

        val notNavigable = findNotNavigable(view)
        if (notNavigable != null) {
            skip(oldFocus, view, notNavigable)
            return
        }
        if (moveIntoScrollView(view)) return

        view.setOnKeyListener(keyListener)
        // React Native's ScrollView doesn't scroll to a focused child: ask for the view's rectangle,
        // which a ScrollView it is in scrolls into sight
        view.requestRectangleOnScreen(Rect(0, 0, view.width, view.height), false)

        previousForeground = view.foreground
        view.foreground = if (view is EditText) ScrollCompensated(view, createRing()) else createRing()
        highlighted = WeakReference(view)
    }

    /**
     * A ScrollView takes the focus itself only when it has nothing to focus inside, or when Android
     * restores the focus and the view that had it is gone - e.g. the Devices page switching from
     * its tiles to a list. Down from it then went past all its rows to the view below it, as they
     * aren't entirely below it. If it has views to focus, the first one gets the focus.
     *
     * Without any, it keeps the focus if its content scrolls (long text), so the keys scroll it.
     * If not, there is nothing to do there - a dialog's body with only text ("Loading video",
     * "Delete Ride") took the focus when the dialog opened, where OK did nothing - and the focus
     * moves on to the nearest view below it, the dialog's buttons.
     *
     * @return whether the focus is moved on
     */
    private fun moveIntoScrollView(view: View): Boolean {
        if (view !is ScrollView && view !is HorizontalScrollView) return false
        if (firstFocusableIn(view) == null && canScroll(view)) return false
        // called for every frame while the ScrollView has the focus: one series of attempts is enough
        if (passingFocusOn?.get() !== view) {
            passingFocusOn = WeakReference(view)
            view.post { passFocusOn(view, PASS_FOCUS_ATTEMPTS) }
        }
        return true
    }

    private fun firstFocusableIn(view: View): View? {
        val focusables = ArrayList<View>()
        view.addFocusables(focusables, View.FOCUS_DOWN)
        return focusables.firstOrNull { it !== view && it.isShown && findNotNavigable(it) == null }
    }

    // the ScrollView whose focus is being passed on
    private var passingFocusOn: WeakReference<View>? = null

    /**
     * A dialog without anything to focus in its ScrollView gets the focus there as well, possibly
     * before its buttons are laid out - and maybe without another frame after that, so it is tried
     * again. Else the focus stayed on the ScrollView, without a ring, until the next key.
     */
    private fun passFocusOn(view: View, attempts: Int) {
        if (!view.isFocused || view.isInTouchMode) {
            passingFocusOn = null
            return
        }
        // looked up for every attempt: the content may change meanwhile, e.g. from "Connecting" to a
        // page with an input
        val next = firstFocusableIn(view) ?: search(view, View.FOCUS_DOWN)
        // the search returns the ScrollView itself when there is nothing else yet
        val passedOn = next != null && next !== view && next.requestFocus(View.FOCUS_DOWN)
        if (!passedOn && attempts > 1) view.postDelayed({ passFocusOn(view, attempts - 1) }, PASS_FOCUS_DELAY)
        else passingFocusOn = null
    }

    private fun canScroll(view: View): Boolean =
        view.canScrollVertically(1) || view.canScrollVertically(-1) ||
            view.canScrollHorizontally(1) || view.canScrollHorizontally(-1)

    /**
     * Views that take the focus but can't be used with a remote, and keep the D-pad keys once
     * focused: the video player of a ride (media3 PlayerView, from react-native-video) for its own
     * controls, which the app doesn't use, and maps (MapLibre, Google Maps) for panning. Anything
     * else that fills (almost) the whole window is no control to point at either - except a ScrollView,
     * whose content would be blocked with it.
     *
     * Matched by class name, as react-native-video and the map libraries are separate packages;
     * this relies on release builds not being minified (enableProguardInReleaseBuilds = false).
     *
     * @return the view, or the map that contains it (e.g. its attribution button), if it is one
     */
    private fun findNotNavigable(view: View): View? {
        val name = view.javaClass.simpleName
        if (name == "PlayerView" || coversWindow(view) || isDisplayOnlySwitch(view)) return view

        var current: View? = view
        while (current != null) {
            if (current.javaClass.simpleName.endsWith("MapView")) return current
            current = current.parent as? View
        }
        return null
    }

    /**
     * A switch that only shows a state: the view around it takes the touches (pointerEvents "none"
     * on its wrapper). Android makes every switch focusable, but OK does nothing on this one.
     */
    private fun isDisplayOnlySwitch(view: View): Boolean {
        if (view !is CompoundButton) return false
        val wrapper = view.parent as? ReactPointerEventsView ?: return false
        return wrapper.pointerEvents == PointerEvents.NONE || wrapper.pointerEvents == PointerEvents.BOX_ONLY
    }

    private fun coversWindow(view: View): Boolean {
        if (view is ScrollView || view is HorizontalScrollView) return false
        val root = view.rootView
        if (root.width == 0 || root.height == 0) return false
        return view.width >= root.width * COVER_RATIO && view.height >= root.height * COVER_RATIO
    }

    // Takes `notNavigable` (the focused view, or the map it is in) out of the focus order for good
    // and moves on from the view that had the focus, in the direction the focus was moving - taken
    // from where the two focused views are
    private fun skip(from: View?, focused: View, notNavigable: View) {
        notNavigable.isFocusable = false
        notNavigable.isFocusableInTouchMode = false
        if (notNavigable is ViewGroup) notNavigable.descendantFocusability = ViewGroup.FOCUS_BLOCK_DESCENDANTS

        val origin = from?.takeIf { it.isAttachedToWindow && it.isFocusable } ?: return
        val direction = directionBetween(origin, focused)
        val next = origin.focusSearch(direction)
        (next ?: origin).requestFocus()
    }

    private fun directionBetween(from: View, to: View): Int {
        val a = IntArray(2)
        val b = IntArray(2)
        from.getLocationOnScreen(a)
        to.getLocationOnScreen(b)
        val dx = (b[0] + to.width / 2) - (a[0] + from.width / 2)
        val dy = (b[1] + to.height / 2) - (a[1] + from.height / 2)
        // left/right only moves within a row: anything clearly above or below was reached by up/down
        return when {
            abs(dy) > from.height / 2 -> if (dy > 0) View.FOCUS_DOWN else View.FOCUS_UP
            dx > 0 -> View.FOCUS_RIGHT
            else -> View.FOCUS_LEFT
        }
    }

    private fun clearHighlight() {
        highlighted?.get()?.let { it.foreground = previousForeground }
        highlighted = null
        previousForeground = null
    }

    // The view the focus jumped to may be a text field as well. It loses the focus without a key when
    // the focus is given back, but must not get it back in turn: the two took it from each other forever.
    private fun restoreFocusIfLostWithoutKey(textField: View) {
        if (!textField.isAttachedToWindow || !textField.isShown || textField.isInTouchMode) return
        val keyed = keyedTextField?.get() === textField && SystemClock.uptimeMillis() - keyedTextFieldAt < KEY_TIMEOUT_MS
        if (keyed) return

        textField.post {
            if (!textField.isAttachedToWindow || !textField.isShown || textField.isInTouchMode) return@post
            // the focus change is reported (focusListener) before requestFocus returns
            restoringFocus = true
            try {
                textField.requestFocus()
            } finally {
                restoringFocus = false
            }
        }
    }

    /**
     * Moves the focus with a direction key before anything else handles the key. Key events reach
     * the focused view before the ScrollView it is in, which otherwise scrolls on its own and only
     * looks for the next focusable view inside itself - at the end of a dialog's content the focus
     * never reached the buttons below it. Without a view in that direction the key is left alone,
     * so a ScrollView still scrolls to content that has nothing focusable.
     *
     * In a single-line text field, left/right move the cursor and leave the field only at the
     * start / the end of the text; a multi-line field keeps all its keys.
     */
    private fun moveFocus(view: View, keyCode: Int, event: KeyEvent): Boolean {
        if (event.action != KeyEvent.ACTION_DOWN) return false
        if (view is EditText && (view.inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE) != 0) return false

        val direction = when (keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> View.FOCUS_UP
            KeyEvent.KEYCODE_DPAD_DOWN -> View.FOCUS_DOWN
            KeyEvent.KEYCODE_DPAD_LEFT -> View.FOCUS_LEFT.takeIf { view !is EditText || view.selectionEnd == 0 }
            KeyEvent.KEYCODE_DPAD_RIGHT -> View.FOCUS_RIGHT.takeIf { view !is EditText || view.selectionStart == view.length() }
            else -> null
        } ?: return false

        val next = search(view, direction)
        if (scrollToHiddenViews(view, next, direction)) return true
        return next?.requestFocus(direction) ?: false
    }

    /**
     * On Android a list (FlatList) detaches the rows scrolled out of its view
     * (removeClippedSubviews), so they aren't there to move the focus to: after scrolling down,
     * up from the first row in view went to the filter above the list, and the rows above could
     * not be reached any more. When up/down would leave the ScrollView that holds the focused view
     * (or is it), and it can still scroll that way, it is scrolled by a third of its height instead
     * - which attaches the rows coming into view - and the focus moves on to the nearest of them.
     * Content without anything to focus (long text) is scrolled the same way, press by press,
     * before the focus leaves it.
     *
     * @return whether the key was used for scrolling
     */
    private fun scrollToHiddenViews(view: View, next: View?, direction: Int): Boolean {
        if (direction != View.FOCUS_UP && direction != View.FOCUS_DOWN) return false
        val scroll = enclosingScrollView(view) ?: return false
        if (next != null && isInside(next, scroll)) return false
        val sign = if (direction == View.FOCUS_UP) -1 else 1
        if (!scroll.canScrollVertically(sign)) return false

        // At its end, a ScrollView with a padding in its style still says that it can scroll: React
        // Native lays the content out below the padding, which counts as content to scroll to. The
        // focus never left it then (the Apps dialog with an app opened: Close was out of reach).
        val scrolledFrom = scroll.scrollY
        scroll.scrollBy(0, sign * maxOf(view.height, scroll.height / 3))
        // Nor is the key used up by a few last pixels: the rows of the ride's start dialog come out
        // slightly higher than their ScrollView, and down from them seemed to do nothing at first.
        if (abs(scroll.scrollY - scrolledFrom) <= PixelUtil.toPixelFromDIP(SCROLL_SLACK_DP)) return false
        focusRevealed(view, scroll, direction, REVEAL_FRAMES)
        return true
    }

    // The rows scrolled into view are attached on one of the next frames
    private fun focusRevealed(view: View, scroll: ScrollView, direction: Int, framesLeft: Int) {
        scroll.postOnAnimation {
            if (!view.isFocused) return@postOnAnimation
            val revealed = search(view, direction)
            if (revealed != null && isInside(revealed, scroll)) revealed.requestFocus(direction)
            else if (framesLeft > 1) focusRevealed(view, scroll, direction, framesLeft - 1)
        }
    }

    private fun enclosingScrollView(view: View): ScrollView? {
        var current: View? = view
        while (current != null) {
            if (current is ScrollView) return current
            current = current.parent as? View
        }
        return null
    }

    private fun isInside(view: View, ancestor: View): Boolean {
        var current: View? = view
        while (current != null) {
            if (current === ancestor) return true
            current = current.parent as? View
        }
        return false
    }

    /**
     * The nearest view in the key's direction, among the views entirely on that side of the focused
     * one. Android's own search weighs a sideways offset so heavily that from a row as wide as the
     * page, up went past a button just above it at the side ("Import Routes" above the filter bar)
     * to a tab in the middle of the top bar. And a view that only ends further in that direction
     * counted as being there: down from the last of three buttons went to a link in the column
     * next to them, not to the dialog's buttons, and right from that button went up to a link
     * above it instead of to the column next to it.
     *
     * Views level with the focused one (overlapping it across the direction) come first, the
     * nearest of them; otherwise the one Android's weighting picks. An explicit nextFocus... id,
     * or no view entirely on that side, leaves it to Android's search.
     */
    private fun search(view: View, direction: Int): View? {
        val root = view.rootView as? ViewGroup
        if (explicitNextFocusId(view, direction) != View.NO_ID || root == null) return view.focusSearch(direction)

        val from = rectIn(view)
        val focusables = ArrayList<View>()
        root.addFocusables(focusables, direction)
        val candidates = focusables
            .filter { it !== view && it.isShown && it.width > 0 && it.height > 0 && findNotNavigable(it) == null }
            .map { it to visibleRectIn(it) }
            .filter { (_, r) -> distance(from, r, direction) >= 0 }
        if (candidates.isEmpty()) return view.focusSearch(direction)

        val vertical = direction == View.FOCUS_UP || direction == View.FOCUS_DOWN
        // how far a view is off the focused one's line, and from where the focused view starts
        val offset = { r: Rect -> if (vertical) abs(r.centerX() - from.centerX()) else abs(r.centerY() - from.centerY()) }
        val startOffset = { r: Rect -> if (vertical) abs(r.left - from.left) else abs(r.top - from.top) }
        val level = candidates.filter { (_, r) ->
            if (vertical) r.left < from.right && r.right > from.left else r.top < from.bottom && r.bottom > from.top
        }
        val best = if (level.isNotEmpty()) {
            // of a row at the same distance, the one that starts nearest to where the focused view starts
            level.minWithOrNull(compareBy({ distance(from, it.second, direction) }, { startOffset(it.second) }, { offset(it.second) }))
        } else {
            // Android's FocusFinder weighting
            candidates.minByOrNull { (_, r) ->
                val d = distance(from, r, direction).toLong()
                13L * d * d + offset(r).toLong() * offset(r)
            }
        }
        return best?.first
    }

    private fun explicitNextFocusId(view: View, direction: Int): Int = when (direction) {
        View.FOCUS_UP -> view.nextFocusUpId
        View.FOCUS_DOWN -> view.nextFocusDownId
        View.FOCUS_LEFT -> view.nextFocusLeftId
        else -> view.nextFocusRightId
    }

    // How far `to` is from `from` in the direction; negative if it isn't entirely on that side.
    // Rows without a gap can overlap by a pixel or two, as their positions are rounded to whole
    // pixels - such a row counts as next to the focused one, or the focus would skip it.
    private fun distance(from: Rect, to: Rect, direction: Int): Int {
        val gap = when (direction) {
            View.FOCUS_UP -> from.top - to.bottom
            View.FOCUS_DOWN -> to.top - from.bottom
            View.FOCUS_LEFT -> from.left - to.right
            else -> to.left - from.right
        }
        return if (gap in -ROUNDING_PX..-1) 0 else gap
    }

    // The view's bounds in its window. Not offsetDescendantRectToMyCoords: that counts the view's
    // own scroll as well, and a right-aligned single-line text field scrolls its text far to the
    // side - the field ended up a million pixels to the left, and never counted as below or
    // above anything (the Start / Reality fields of a route with segments could not be reached).
    private fun rectIn(view: View): Rect {
        val location = IntArray(2)
        view.getLocationInWindow(location)
        return Rect(location[0], location[1], location[0] + view.width, location[1] + view.height)
    }

    // The part of the view its ScrollView shows. The hidden part of a row cut off at the end of a
    // list lies below the buttons under the list: up from there skipped the row.
    private fun visibleRectIn(view: View): Rect {
        val rect = rectIn(view)
        val scroll = enclosingScrollView(view)?.takeIf { it !== view } ?: return rect
        val visible = Rect(rect)
        return if (visible.intersect(rectIn(scroll))) visible else rect
    }

    // White ring with a dark edge inside, visible on light and dark backgrounds and on the app's
    // orange buttons alike
    private fun createRing(): Drawable {
        val radius = PixelUtil.toPixelFromDIP(RADIUS_DP)
        val outer = GradientDrawable().apply {
            cornerRadius = radius
            setStroke(PixelUtil.toPixelFromDIP(OUTER_DP).toInt(), Color.WHITE)
        }
        val inner = GradientDrawable().apply {
            cornerRadius = radius
            setStroke(PixelUtil.toPixelFromDIP(INNER_DP).toInt(), INNER_COLOR)
        }
        val inset = PixelUtil.toPixelFromDIP(OUTER_DP).toInt()
        return LayerDrawable(arrayOf(outer, inner)).apply {
            setLayerInset(1, inset, inset, inset, inset)
        }
    }

    private companion object {
        const val OUTER_DP = 3f
        const val INNER_DP = 1.5f
        const val RADIUS_DP = 6f
        const val COVER_RATIO = 0.9f
        // how many frames to wait for rows scrolled into view (scrollToHiddenViews)
        const val REVEAL_FRAMES = 5
        const val SCROLL_SLACK_DP = 8f
        const val ROUNDING_PX = 2
        // a key on a text field moves the focus right away; anything later took it otherwise
        const val KEY_TIMEOUT_MS = 500L
        const val FIND_WINDOW_INTERVAL = 200L
        // passFocusOn: for a second
        const val PASS_FOCUS_ATTEMPTS = 20
        const val PASS_FOCUS_DELAY = 50L
        val INNER_COLOR = Color.parseColor("#1E1E1E")
    }
}

/**
 * Draws [ring] where the view is on screen, for a view that scrolls its content: a single-line text
 * field lays its text out very wide and scrolls it into place (by far, if it is right-aligned), and
 * a view's foreground is drawn in scrolled content coordinates - so the ring would be far outside
 * the field.
 */
private class ScrollCompensated(private val view: View, private val ring: Drawable) : Drawable() {
    override fun draw(canvas: Canvas) {
        val saved = canvas.save()
        canvas.translate(view.scrollX.toFloat(), view.scrollY.toFloat())
        ring.bounds = bounds
        ring.draw(canvas)
        canvas.restoreToCount(saved)
    }

    override fun setAlpha(alpha: Int) {
        ring.alpha = alpha
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        ring.colorFilter = colorFilter
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
