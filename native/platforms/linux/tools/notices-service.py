#!/usr/bin/env python3
# A stand-in for the desktop's notices, for a session bus of its own (notices.sh): prints what it is
# asked, and presses a notice whose text is "press me".
import gi
gi.require_version('Gio', '2.0')
from gi.repository import Gio, GLib

XML = '''<node><interface name="org.freedesktop.Notifications">
<method name="Notify"><arg direction="in" type="s"/><arg direction="in" type="u"/><arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="in" type="as"/><arg direction="in" type="a{sv}"/><arg direction="in" type="i"/><arg direction="out" type="u"/></method>
<method name="CloseNotification"><arg direction="in" type="u"/></method>
<method name="GetCapabilities"><arg direction="out" type="as"/></method>
<signal name="ActionInvoked"><arg type="u"/><arg type="s"/></signal><signal name="ActivationToken"><arg type="u"/><arg type="s"/></signal>
</interface></node>'''
last = 0


def call(bus, sender, path, iface, method, args, inv):
    global last
    a = args.unpack()
    if method == 'GetCapabilities':
        return inv.return_value(GLib.Variant('(as)', (['body', 'actions', 'body-markup'],)))
    if method == 'CloseNotification':
        print('close', a[0], flush=True)
        return inv.return_value(None)
    app, was, icon, title, body, actions, hints, wait = a
    last = was or last + 1
    print('notify', last, 'new' if not was else 'again', repr(title), repr(body), 'urgency', hints['urgency'], hints['desktop-entry'], 'picture', *hints['image-data'][:2], len(hints['image-data'][6]), flush=True)
    inv.return_value(GLib.Variant('(u)', (last,)))
    if body == 'press me':
        for name, word in (('ActivationToken', 'a token'), ('ActionInvoked', 'default')):
            bus.emit_signal(None, path, iface, name, GLib.Variant('(us)', (last, word)))


node = Gio.DBusNodeInfo.new_for_xml(XML)
Gio.bus_own_name(Gio.BusType.SESSION, 'org.freedesktop.Notifications', 0, lambda b, n: b.register_object('/org/freedesktop/Notifications', node.interfaces[0], call, None, None), None, None)
GLib.MainLoop().run()
