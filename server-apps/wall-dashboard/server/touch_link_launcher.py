import sys
from pathlib import Path
from urllib.parse import urlsplit

import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")

from gi.repository import Gtk, Gdk, WebKit2, Pango, GLib

profile = Path.home() / ".local/share/wall-dashboard/launcher"
profile.mkdir(parents=True, exist_ok=True, mode=0o700)

manager = WebKit2.WebsiteDataManager(
    base_data_directory=str(profile / "data"),
    base_cache_directory=str(profile / "cache")
)

context = WebKit2.WebContext.new_with_website_data_manager(manager)

context.get_cookie_manager().set_persistent_storage(
    str(profile / "cookies.sqlite"),
    WebKit2.CookiePersistentStorage.SQLITE
)

class Launcher:
    def __init__(self, url):
        self.window = Gtk.Window(title="Home Dashboard Browser")
        self.window.set_default_size(1200, 700)
        self.window.set_decorated(False)
        self.window.connect("destroy", lambda *_: Gtk.main_quit())

        root = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        toolbar = Gtk.Box(spacing=10)
        toolbar.set_name("toolbar")

        self.back = self.button("← Back", lambda *_: self.navigate("back"))
        self.forward = self.button("Forward →", lambda *_: self.navigate("forward"))
        self.reload = self.button("↻ Reload", lambda *_: self.navigate("reload"))

        self.title = Gtk.Label(label="Loading…")
        self.title.set_name("website-title")
        self.title.set_ellipsize(Pango.EllipsizeMode.END)

        return_button = self.button(
            "✕  Return to Dashboard",
            lambda *_: self.window.destroy()
        )
        return_button.set_name("return-button")

        for button in (self.back, self.forward, self.reload):
            toolbar.pack_start(button, False, False, 0)

        toolbar.pack_start(self.title, True, True, 10)
        toolbar.pack_end(return_button, False, False, 0)

        self.tabs = Gtk.Notebook()
        self.tabs.connect(
            "switch-page", lambda *_: GLib.idle_add(self.refresh)
        )
        self.labels = {}

        root.pack_start(toolbar, False, False, 0)
        root.pack_start(self.tabs, True, True, 0)
        self.window.add(root)

        self.style()
        first = WebKit2.WebView.new_with_context(context)
        self.add_view(first)
        first.load_uri(url)

        self.window.show_all()
        self.tabs.set_show_tabs(False)
        self.window.fullscreen()
        self.window.present()

    def button(self, text, callback):
        b = Gtk.Button(label=text)
        b.connect("clicked", callback)
        return b

    def active_view(self):
        return self.tabs.get_nth_page(self.tabs.get_current_page())

    def navigate(self, action):
        view = self.active_view()
        if view is None:
            return

        if action == "back" and view.can_go_back():
            view.go_back()
        elif action == "forward" and view.can_go_forward():
            view.go_forward()
        elif action == "reload":
            view.reload()

    def add_view(self, view):
        label = Gtk.Label(label="Loading…")
        label.set_ellipsize(Pango.EllipsizeMode.END)
        label.set_max_width_chars(24)

        tab = Gtk.Box(spacing=8)
        tab.pack_start(label, True, True, 0)
        tab.pack_end(
            self.button("×", lambda *_: self.close_view(view)),
            False, False, 0
        )
        self.labels[view] = label

        view.connect("notify::title", self.refresh_view)
        view.connect("notify::uri", self.refresh_view)
        view.connect("load-changed", self.refresh_view)
        view.connect("create", self.popup)
        view.connect("close", self.close_view)

        # Keep the dashboard return toolbar visible.
        view.connect("enter-fullscreen", lambda *_: True)
        view.connect("leave-fullscreen", lambda *_: True)

        # Do not grant camera or microphone access automatically.
        view.connect("permission-request", self.deny_permission)

        index = self.tabs.append_page(view, tab)
        tab.show_all()
        view.show()

        self.tabs.set_show_tabs(self.tabs.get_n_pages() > 1)
        self.tabs.set_current_page(index)
        self.refresh()

    def deny_permission(self, view, request):
        request.deny()
        return True

    def popup(self, source, action):
        view = WebKit2.WebView.new_with_related_view(source)
        self.add_view(view)
        return view

    def close_view(self, view, *_):
        index = self.tabs.page_num(view)

        if self.tabs.get_n_pages() <= 1:
            self.window.destroy()
            return

        if index >= 0:
            self.tabs.remove_page(index)

        self.labels.pop(view, None)
        self.tabs.set_show_tabs(self.tabs.get_n_pages() > 1)
        self.refresh()

    def refresh_view(self, view, *_):
        label = self.labels.get(view)

        if label:
            label.set_text(view.get_title() or "Loading…")

        self.refresh()

    def refresh(self):
        view = self.active_view()

        if view:
            host = urlsplit(view.get_uri() or "").hostname or ""
            self.title.set_text(view.get_title() or host or "Loading…")
            self.back.set_sensitive(view.can_go_back())
            self.forward.set_sensitive(view.can_go_forward())

        return False

    def style(self):
        provider = Gtk.CssProvider()
        provider.load_from_data(b"""
        #toolbar {
            background: #101b2a;
            padding: 10px;
        }
        #toolbar button {
            background-image: none;
            background-color: #233b52;
            color: #eef7ff;
            border: 1px solid #476781;
            border-radius: 10px;
            min-height: 52px;
            padding: 0 16px;
            font-size: 16px;
            font-weight: bold;
        }
        #toolbar button:disabled {
            opacity: 0.4;
        }
        #toolbar #return-button {
            background-color: #197ba5;
            color: white;
        }
        #website-title {
            color: #edf5ff;
            font-size: 17px;
            font-weight: bold;
        }
        """)
        Gtk.StyleContext.add_provider_for_screen(
            Gdk.Screen.get_default(),
            provider,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
        )

Launcher(sys.argv[1])
Gtk.main()
