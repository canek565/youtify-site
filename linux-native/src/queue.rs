use gtk::prelude::*;
use std::{cell::RefCell, rc::Rc};
use tokio::sync::oneshot;

const PAGE: usize = 32;
type Reply = Rc<RefCell<Option<oneshot::Sender<Option<usize>>>>>;

fn finish(reply: &Reply, slot: Option<usize>) {
    if let Some(sender) = reply.borrow_mut().take() {
        let _ = sender.send(slot);
    }
}

#[tauri::command]
pub async fn show_queue(
    window: tauri::WebviewWindow,
    tracks: Vec<(String, String)>,
    current: Option<usize>,
    labels: [String; 4],
) -> Result<Option<usize>, String> {
    if window.label() != "main" || tracks.len() > 20000 {
        return Err("Invalid queue".into());
    }
    let (tx, rx) = oneshot::channel();
    let parent = window.clone();
    window.run_on_main_thread(move || {
        let Ok(owner) = parent.gtk_window() else { return };
        let dialog = gtk::Dialog::new();
        dialog.set_transient_for(Some(&owner));
        dialog.set_modal(true);
        dialog.set_title(&labels[0]);
        dialog.set_default_size(510,540);
        dialog.set_widget_name("youtify-queue");
        let theme=gtk::CssProvider::new();
        let _=theme.load_from_data(b"#youtify-queue, #youtify-queue viewport {background:#19191f;color:white}
        #youtify-queue button, #youtify-queue entry {background:#24242b;color:white;border:0;border-radius:10px;padding:9px;font-family:Manrope,sans-serif}
        #youtify-queue button:hover {background:#34343d}
        #youtify-queue button.now {color:#1ed760;background:#10291c}");
        let Some(screen)=gtk::prelude::WidgetExt::screen(&dialog) else {return};
        gtk::StyleContext::add_provider_for_screen(&screen,&theme,gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
        let box_=dialog.content_area();
        box_.set_spacing(8);
        box_.set_border_width(14);
        let input=gtk::SearchEntry::new();
        input.set_placeholder_text(Some(&labels[1]));
        let body=gtk::Box::new(gtk::Orientation::Vertical,3);
        let scroll=gtk::ScrolledWindow::new(None::<&gtk::Adjustment>,None::<&gtk::Adjustment>);
        scroll.set_policy(gtk::PolicyType::Never,gtk::PolicyType::Automatic);
        scroll.add(&body);
        let bar=gtk::Box::new(gtk::Orientation::Horizontal,6);
        let prev=gtk::Button::with_label("‹");
        let next=gtk::Button::with_label("›");
        let active=gtk::Button::with_label(&labels[2]);
        let count=gtk::Label::new(None);
        bar.pack_start(&prev,false,false,0);
        bar.pack_start(&count,true,true,0);
        bar.pack_start(&next,false,false,0);
        bar.pack_start(&active,false,false,0);
        box_.pack_start(&input,false,false,0);
        box_.pack_start(&scroll,true,true,0);
        box_.pack_start(&bar,false,false,0);
        let reply=Rc::new(RefCell::new(Some(tx)));
        let close=reply.clone();
        dialog.connect_destroy(move |_|{
            gtk::StyleContext::remove_provider_for_screen(&screen,&theme);
            finish(&close,None);
        });
        dialog.connect_response(|d,r|{if r!=gtk::ResponseType::DeleteEvent {d.close()}});
        let weak=dialog.downgrade();
        let keys:Vec<_>=tracks.iter().map(|(t,a)|format!("{t} {a}").to_lowercase()).collect();
        let page=Rc::new(std::cell::Cell::new(0usize));
        let cursor=page.clone();
        let query=input.downgrade();
        let back=prev.downgrade();
        let forward=next.downgrade();
        let list=body.downgrade();
        input.connect_activate(move |_|{
            if let Some(first)=list.upgrade().and_then(|l|l.children().into_iter().next()){
                if let Ok(b)=first.downcast::<gtk::Button>() {b.emit_clicked()}
            }
        });
        let redraw=Rc::new(move |target:usize|{
            let Some(field)=query.upgrade() else{return};
            let term=field.text().trim().to_lowercase();
            let found:Vec<_>=keys.iter().enumerate().filter_map(|(i,k)|k.contains(&term).then_some(i)).collect();
            let first=target.min(found.len().saturating_sub(1));
            cursor.set(first);
            let end=(first+PAGE).min(found.len());
            if let Some(b)=back.upgrade(){b.set_sensitive(first>0)}
            if let Some(b)=forward.upgrade(){b.set_sensitive(end<found.len())}
            count.set_text(&format!("{}–{} / {}", if found.is_empty(){0}else{first+1},end,found.len()));
            for child in body.children(){body.remove(&child)}
            if found.is_empty(){body.add(&gtk::Label::new(Some(&labels[3])))}
            for &slot in &found[first..end] {
                let (title,artist)=&tracks[slot];
                let button=gtk::Button::new();
                let caption=gtk::Label::new(Some(&format!("{}   {}\n      {}",slot+1,title,artist)));
                caption.set_xalign(0.0);
                caption.set_ellipsize(gtk::pango::EllipsizeMode::End);
                button.add(&caption);
                if Some(slot)==current {button.style_context().add_class("now")}
                let w=weak.clone();
                let result=reply.clone();
                button.connect_clicked(move |_|{
                    finish(&result,Some(slot));
                    if let Some(d)=w.upgrade(){d.close()}
                });
                body.pack_start(&button,false,false,0);
            }
            body.show_all();
            scroll.vadjustment().set_value(0.0);
        });
        let render=redraw.clone();
        input.connect_changed(move |_|render(0));
        let render=redraw.clone();
        let index=page.clone();
        prev.connect_clicked(move |_|render(index.get().saturating_sub(PAGE)));
        let render=redraw.clone();
        next.connect_clicked(move |_|render(page.get()+PAGE));
        let start=current.unwrap_or(0)/PAGE*PAGE;
        redraw(start);
        active.set_sensitive(current.is_some());
        let focus=input.clone();active.connect_clicked(move |_|{input.set_text("");redraw(start)});
        dialog.show_all();
        focus.grab_focus();
    }).map_err(|e|e.to_string())?;
    rx.await.map_err(|e| e.to_string())
}
