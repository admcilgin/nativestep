#if canImport(UIKit)
import NativeStepKit
import UIKit

/// What the user can see and touch, read from the accessibility tree of the app's windows (PROTOCOL.md §3 `layout`).
@MainActor
func screenLayout() -> [String: JSONValue] {
    let windows = UIApplication.shared.connectedScenes
        .compactMap { $0 as? UIWindowScene }
        .flatMap(\.windows)
        .filter { !$0.isHidden }
        .sorted { $0.windowLevel < $1.windowLevel }
    let screen = windows.first?.screen.bounds ?? .zero
    var elements: [JSONValue] = []
    for window in windows { collect(window, screen: screen, into: &elements) }
    return [
        "screen": ["width": .int(Int(screen.width)), "height": .int(Int(screen.height))],
        "elements": .array(elements),
    ]
}

/// SwiftUI builds its accessibility tree only once something asks for it, as VoiceOver and UI tests do. This is the
/// switch UI tests flip. It is private API, so the call is compiled into debug builds only (R20): a release binary
/// must not carry the symbol's name.
@MainActor
func enableAccessibilityTree() {
    #if DEBUG
    guard !accessibilityTreeEnabled else { return }
    accessibilityTreeEnabled = true
    let library = dlopen("/usr/lib/libAccessibility.dylib", RTLD_NOW)
    guard let symbol = dlsym(library, "_AXSSetAutomationEnabled") else { return print("nativestep: no accessibility switch; layout will be empty") }
    unsafeBitCast(symbol, to: (@convention(c) (UInt8) -> Void).self)(1)
    #endif
}

@MainActor private var accessibilityTreeEnabled = false

@MainActor
private func collect(_ object: NSObject, screen: CGRect, into out: inout [JSONValue], depth: Int = 0) {
    guard depth < 80, !object.accessibilityElementsHidden else { return }
    if let view = object as? UIView, view.isHidden || view.alpha < 0.01 { return }
    if object.isAccessibilityElement {
        if let element = element(object, screen: screen) { out.append(element) }
        return
    }
    var children: [NSObject] = []
    if let listed = object.accessibilityElements {
        children = listed.compactMap { $0 as? NSObject }
    } else {
        let count = object.accessibilityElementCount()
        if count != NSNotFound, count > 0 {
            children = (0..<count).compactMap { object.accessibilityElement(at: $0) as? NSObject }
        } else if let view = object as? UIView {
            children = view.subviews
        }
    }
    // A sheet or an alert hides what is behind it from the user, and so from the layout.
    if let modal = children.last(where: { ($0 as? UIView)?.accessibilityViewIsModal == true }) { children = [modal] }
    for child in children { collect(child, screen: screen, into: &out, depth: depth + 1) }
}

@MainActor
private func element(_ object: NSObject, screen: CGRect) -> JSONValue? {
    let frame = object.accessibilityFrame
    guard frame.width > 0, frame.height > 0, frame.intersects(screen) else { return nil }
    let traits = object.accessibilityTraits
    var o: [String: JSONValue] = [
        "kind": .string(kind(object, traits)),
        "enabled": .bool(!traits.contains(.notEnabled)),
        "frame": [.int(Int(frame.minX.rounded())), .int(Int(frame.minY.rounded())),
                  .int(Int(frame.width.rounded())), .int(Int(frame.height.rounded()))],
    ]
    // Cut by the screen's edge: a list goes on below it. The other platform's screen may end a row earlier or later.
    if !screen.insetBy(dx: -1, dy: -1).contains(frame) { o["clipped"] = .bool(true) }
    // SwiftUI's accessibility nodes are not UIAccessibilityIdentification, but they answer the selector.
    if object.responds(to: Selector(("accessibilityIdentifier"))),
       let id = object.value(forKey: "accessibilityIdentifier") as? String, !id.isEmpty {
        // The navigation bar's own back button sends the stack's `goBack` (R15).
        o["id"] = .string(id == "BackButton" ? "goBack" : id)
    }
    var text = object.accessibilityLabel
    var value = object.accessibilityValue
    if let field = object as? UITextField {
        // An empty field reports its placeholder as its value, and a search field as its label; it shows only
        // while the field is empty. A password is not written to a layout file.
        let filled = field.text?.isEmpty == false
        if text == nil || text == field.placeholder { text = filled ? nil : field.placeholder }
        value = field.isSecureTextEntry ? nil : field.text
    }
    if let text, !text.isEmpty { o["text"] = .string(text) }
    if let value, !value.isEmpty { o["value"] = .string(value) }
    if traits.contains(.selected) { o["selected"] = true }
    return .object(o)
}

@MainActor
private func kind(_ object: NSObject, _ traits: UIAccessibilityTraits) -> String {
    if object is UITextField || object is UITextView || traits.contains(.searchField) { return "field" }
    if traits.contains(.toggleButton) || object is UISwitch { return "switch" }
    if traits.contains(.button) || traits.contains(.link) { return "button" }
    if traits.contains(.image) { return "image" }
    if traits.contains(.staticText) || traits.contains(.header) { return "text" }
    return "other"
}
#endif
