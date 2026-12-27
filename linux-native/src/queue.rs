use gtk::gdk_pixbuf::prelude::PixbufLoaderExt;
#[path = "queue_model.rs"]
mod model;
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
    details: Option<Vec<(String, u64)>>,
    labels: [String; 4],
    picker: Option<Vec<String>>,
    track_actions:Option<bool>,
    profile_actions: Option<[String;3]>,
    sort_labels:Option<[String;5]>,
) -> Result<Option<usize>, String> {
    if window.label() != "main" || tracks.len() > 20000 {
        return Err("Invalid queue".into());
    }
    let picking=picker.is_some();
    let covers=picker.unwrap_or_default();
    if picking && (covers.len()!=tracks.len() || covers.iter().map(String::len).sum::<usize>()>4000000){return Err("Invalid playlists".into())}
    let current=current.filter(|&slot|slot<tracks.len());
    let details=details.unwrap_or_default();
    if !details.is_empty() && details.len()!=tracks.len(){return Err("Invalid queue details".into())}
    let keys:Vec<_>=tracks.iter().enumerate().map(|(i,(t,a))|model::search_key(t,a,details.get(i).map_or("",|d|d.0.as_str()))).collect();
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
        input.set_tooltip_text(Some(r#"artist:"The Band"  album:Moon  -title:live  #1-20"#));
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
        let sort=gtk::ComboBoxText::new();
        let reverse=gtk::ToggleButton::with_label("↑↓");
        let finder=sort_labels.is_some();
        if let Some(labels)=sort_labels {
            for label in &labels {sort.append_text(label)}
            sort.set_active(Some(0));
            let header=gtk::Box::new(gtk::Orientation::Horizontal,6);
            header.pack_start(&input,true,true,0);
            header.pack_end(&reverse,false,false,0);
            header.pack_end(&sort,false,false,0);
            box_.pack_start(&header,false,false,0);
        }else{box_.pack_start(&input,false,false,0);}
        let order=sort.downgrade();
        let direction=reverse.downgrade();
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
        input.set_max_length(120);
        let page=Rc::new(std::cell::Cell::new(0usize));
        let cursor=page.clone();
        let query=input.downgrade();
        let back=prev.downgrade();
        let forward=next.downgrade();
        let list=body.downgrade();
        input.connect_activate(move |_|{
            if let Some(first)=list.upgrade().and_then(|l|l.children().into_iter().next()){
                let button=first.downcast_ref::<gtk::Button>().cloned().or_else(||first.downcast_ref::<gtk::Box>()?.children().first()?.clone().downcast::<gtk::Button>().ok());
                if let Some(b)=button {b.emit_clicked()}
            }
        });
        let create=reply.clone();
        let owner_dialog=weak.clone();
        let length=tracks.len();
        let profiles=profile_actions.is_some();
        if let Some(actions)=profile_actions{
            for (i,title) in actions.iter().enumerate(){
                let b=gtk::Button::with_label(title);
                let result=reply.clone();
                let parent=weak.clone();
                b.connect_clicked(move |_|{
                    finish(&result,Some(length+1+i));
                    if let Some(d)=parent.upgrade(){d.close()}
                });
                box_.pack_start(&b,false,false,0);
            }
        }
        let redraw=Rc::new(move |target:usize, follow:bool|{
            let Some(field)=query.upgrade() else{return};
            let term=model::Query::new(&field.text());
            let mut found:Vec<_>=keys.iter().enumerate().filter_map(|(i,k)|term.matches(i,k).then_some(i)).collect();
            if finder{
                match order.upgrade().and_then(|s|s.active()).unwrap_or(0){
                    1=>found.sort_by_cached_key(|&i|tracks[i].0.to_lowercase()),
                    2=>found.sort_by_cached_key(|&i|tracks[i].1.to_lowercase()),
                    3=>found.sort_by_cached_key(|&i|details.get(i).map(|d|d.0.to_lowercase())),
                    4=>found.sort_by_key(|&i|std::cmp::Reverse(details.get(i).map_or(0,|d|d.1))),
                    _=>{}
                }
            }
            if finder && direction.upgrade().is_some_and(|b|b.is_active()){found.reverse()}
            let target=if follow&&finder{current.and_then(|c|found.iter().position(|&i|i==c)).unwrap_or(0)/PAGE*PAGE}else{target};
            let first=target.min(found.len().saturating_sub(1));
            cursor.set(first);
            let end=(first+PAGE).min(found.len());
            if let Some(b)=back.upgrade(){b.set_sensitive(first>0)}
            if let Some(b)=forward.upgrade(){b.set_sensitive(end<found.len())}
            let duration=model::total(found.iter().map(|&slot|details.get(slot).map_or(0,|d|d.1)));
            count.set_text(&format!("{}–{} / {}{}", if found.is_empty(){0}else{first+1},end,found.len(),duration));
            for child in body.children(){body.remove(&child)}
            if found.is_empty(){body.add(&gtk::Label::new(Some(&labels[3])))}
            let mut anchor=None;
            for &slot in &found[first..end] {
                let (title,artist)=&tracks[slot];
                let button=gtk::Button::new();
                let caption=if finder {gtk::Label::new(Some(&format!("{}   {}\n      {} · {}",slot+1,title,artist,details.get(slot).map_or("",|d|d.0.as_str()))))}else if profiles{gtk::Label::new(Some(&format!("{}{}   {artist}",if Some(slot)==current{"✓  "}else{""},title)))}else{gtk::Label::new(Some(&format!("{}   {}\n      {}",slot+1,title,artist)))};
                caption.set_xalign(0.0);
                caption.set_ellipsize(gtk::pango::EllipsizeMode::End);
                let line=gtk::Box::new(gtk::Orientation::Horizontal,8);
                if picking {
                    let image=gtk::Image::from_icon_name(Some(if profiles{"avatar-default"}else{"audio-x-generic"}),gtk::IconSize::LargeToolbar);
                    if let Some((mime,data))=covers[slot].split_once(','){
                        if matches!(mime,"data:image/png;base64"|"data:image/jpeg;base64"|"data:image/webp;base64"){
                            let loader=gtk::gdk_pixbuf::PixbufLoader::new();
                            loader.connect_size_prepared(|l,_,_|l.set_size(38,38));
                            let bytes=gtk::glib::base64_decode(data);
                            let decoded=loader.write(&bytes).is_ok();
                            if loader.close().is_ok() && decoded {
                                if let Some(pic)=loader.pixbuf(){image.set_from_pixbuf(Some(&pic))}
                            }
                        }
                    }
                    line.pack_start(&image,false,false,0);
                }
                line.pack_start(&caption,true,true,0);
                if let Some((album,ms))=details.get(slot) {
                    let duration=gtk::Label::new(Some(&model::clock(*ms)));
                    line.pack_end(&duration,false,false,0);
                    button.set_tooltip_text(Some(&format!("{title} — {artist}\n{album}")));
                }
                button.add(&line);
                if Some(slot)==current {button.style_context().add_class("now"); if follow {anchor=Some(button.clone())}}
                let w=weak.clone();
                let result=reply.clone();
                button.connect_clicked(move |_|{
                    finish(&result,Some(slot));
                    if let Some(d)=w.upgrade(){d.close()}
                });
                if track_actions==Some(true) && !picking {
                    let row=gtk::Box::new(gtk::Orientation::Horizontal,4);
                    let more=gtk::Button::with_label("•••");
                    more.set_tooltip_text(Some(title));
                    let parent=weak.clone();
                    let selection=reply.clone();
                    more.connect_clicked(move |_|{
                        finish(&selection,Some(length+slot));
                        if let Some(d)=parent.upgrade(){d.close()}
                    });
                    let target=more.downgrade();
                    button.connect_button_press_event(move |_,event|{
                        if event.button()==3 {
                            if let Some(b)=target.upgrade(){b.emit_clicked()}
                            return gtk::glib::Propagation::Stop
                        }
                        gtk::glib::Propagation::Proceed
                    });
                    let target=more.downgrade();
                    button.connect_key_press_event(move |_,event|{
                        if event.keyval().name().as_deref()==Some("Menu"){
                            if let Some(b)=target.upgrade(){b.emit_clicked()}
                            return gtk::glib::Propagation::Stop
                        }
                        gtk::glib::Propagation::Proceed
                    });
                    row.pack_start(&button,true,true,0);
                    row.pack_end(&more,false,false,0);
                    body.pack_start(&row,false,false,0);
                }else{body.pack_start(&button,false,false,0);}
            }
            body.show_all();
            let adjustment=scroll.vadjustment();
            adjustment.set_value(0.0);
            if let Some(anchor)=anchor {
                let weak=anchor.downgrade();
                let nested=track_actions==Some(true)&&!picking;
                gtk::glib::idle_add_local_once(move ||{
                    if let Some(row)=weak.upgrade().filter(|row|row.parent().is_some()){
                        let rect=if nested {row.parent().unwrap().allocation()}else{row.allocation()};
                        let offset=rect.y() as f64-(adjustment.page_size()-rect.height() as f64)/2.0;
                        adjustment.set_value(offset.max(0.0));
                    }
                });
            }
        });
        let render=redraw.clone();
        if finder{let update=redraw.clone();sort.connect_changed(move |_|update(0,false));let update=redraw.clone();reverse.connect_toggled(move |_|update(0,false));}
        input.connect_changed(move |_|render(0,false));
        let render=redraw.clone();
        let index=page.clone();
        prev.connect_clicked(move |_|render(index.get().saturating_sub(PAGE),false));
        let render=redraw.clone();
        next.connect_clicked(move |_|render(page.get()+PAGE,false));
        let start=current.unwrap_or(0)/PAGE*PAGE;
        redraw(start,true);
        active.set_sensitive(picking || current.is_some());
        let focus=input.clone();active.connect_clicked(move |_|{if picking {finish(&create,Some(length));if let Some(d)=owner_dialog.upgrade(){d.close()}}else{input.set_text("");redraw(start,true)}});
        dialog.show_all();
        focus.grab_focus();
    }).map_err(|e|e.to_string())?;
    rx.await.map_err(|e| e.to_string())
}
