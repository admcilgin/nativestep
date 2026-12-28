package dev.nativestep.basket

import android.app.Activity
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/**
 * What the user can see and touch, read from the Compose semantics tree of the app's windows (PROTOCOL.md §3
 * `layout`). Debug builds only (R20). Frames are in dp, from the top left of the screen.
 */
internal fun screenLayout(activity: Activity?): Map<String, JsonElement> {
    val windows = if (Build.VERSION.SDK_INT >= 29) WindowInspector.getGlobalWindowViews() else listOfNotNull(activity?.window?.decorView)
    val density = (windows.firstOrNull() ?: return buildJsonObject { putJsonArray("elements") {} }).resources.displayMetrics.density
    var roots = windows.flatMap { it.composeRoots() }.map { root ->
        val origin = IntArray(2).also((root as View)::getLocationOnScreen)
        root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = true).mapNotNull { element(it, origin, density) } to
            root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false).any { it.config.contains(SemanticsProperties.IsDialog) }
    }
    // A dialog hides what is behind it from the user, and so from the layout.
    roots.lastOrNull { it.second }?.let { roots = listOf(it) }
    val screen = windows.first()
    return buildJsonObject {
        putJsonObject("screen") {
            put("width", (screen.width / density).roundToInt())
            put("height", (screen.height / density).roundToInt())
        }
        put("elements", buildJsonArray { roots.forEach { (elements, _) -> elements.forEach(::add) } })
    }
}

private fun View.composeRoots(): List<ViewRootForTest> = when (this) {
    is ViewRootForTest -> listOf(this)
    is ViewGroup -> (0 until childCount).flatMap { getChildAt(it).composeRoots() }
    else -> emptyList()
}

private fun element(node: SemanticsNode, origin: IntArray, density: Float): JsonObject? {
    val config = node.config
    val bounds = node.boundsInRoot
    if (bounds.width <= 0f || bounds.height <= 0f) return null
    val id = config.getOrNull(SemanticsProperties.TestTag)
    val text = (config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }).filter { it.isNotEmpty() }.joinToString(", ")
    val role = config.getOrNull(SemanticsProperties.Role)
    val toggle = config.getOrNull(SemanticsProperties.ToggleableState)
    val kind = when {
        config.contains(SemanticsActions.SetText) -> "field"
        // A radio button is a button with `selected`: iOS has no kind of its own for one.
        toggle != null || role == Role.Switch || role == Role.Checkbox -> "switch"
        config.contains(SemanticsActions.OnClick) || role == Role.Button || role == Role.Tab -> "button"
        role == Role.Image -> "image"
        text.isNotEmpty() -> "text"
        id != null -> "other"
        else -> return null
    }
    // A password is not written to a layout file.
    val value = config.getOrNull(SemanticsProperties.EditableText)?.text?.takeUnless { config.contains(SemanticsProperties.Password) }
        ?: toggle?.let { if (it == ToggleableState.On) "1" else "0" }
    return buildJsonObject {
        if (id != null) put("id", id)
        put("kind", kind)
        if (text.isNotEmpty()) put("text", text)
        if (!value.isNullOrEmpty()) put("value", value)
        put("enabled", !config.contains(SemanticsProperties.Disabled))
        if (config.getOrNull(SemanticsProperties.Selected) == true) put("selected", true)
        // Cut by the screen's edge or a scrolling parent: `boundsInRoot` is the visible part, `size` the whole.
        if (bounds.height < node.size.height - 1 || bounds.width < node.size.width - 1) put("clipped", true)
        putJsonArray("frame") {
            add(((bounds.left + origin[0]) / density).roundToInt())
            add(((bounds.top + origin[1]) / density).roundToInt())
            add((bounds.width / density).roundToInt())
            add((bounds.height / density).roundToInt())
        }
    }
}
