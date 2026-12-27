use gtk::prelude::*;
use std::{rc::Rc,cell::RefCell};
use tokio::sync::oneshot;

#[tauri::command]
pub async fn track_actions(window:tauri::WebviewWindow,title:String,artist:String,labels:Vec<String>)->Result<Option<usize>,String>{
    if window.label()!="main" || labels.is_empty() || labels.len()>12 || labels.iter().chain([&title,&artist]).any(|s|s.len()>4096 || s.contains('\0')) {
        return Err("Invalid dialog".into())
    }
    let (send,receive)=oneshot::channel();
    let parent=window.clone();
    window.run_on_main_thread(move || {
        let Ok(owner)=parent.gtk_window() else{return};
        let dialog=gtk::Dialog::new();
        dialog.set_transient_for(Some(&owner));
        dialog.set_modal(true);
        dialog.set_title(&title);
        dialog.set_default_size(350,-1);
        dialog.set_widget_name("yt-track-actions");
        let Some(screen)=gtk::prelude::WidgetExt::screen(&dialog) else{return};
        let css=gtk::CssProvider::new();
        let _=css.load_from_data(b"#yt-track-actions {background:#19191f;color:white;font-family:Manrope,sans-serif}
            #yt-track-actions label {color:#b4b4bf}
            #yt-track-actions .heading {color:white;font-weight:bold;font-size:18px}
            #yt-track-actions .warning {background:#321419;color:#ff767c;border-radius:10px;padding:12px}
            #yt-track-actions button {color:white;background:#292930;border-radius:10px;border:0;padding:10px 18px}
            #yt-track-actions button:hover {background:#393940}
            #yt-track-actions button.danger {background:#c92334}
            #yt-track-actions button.danger:hover {background:#e83042}");
        gtk::StyleContext::add_provider_for_screen(&screen,&css,gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
        let body=dialog.content_area();
        body.set_border_width(20);
        body.set_spacing(5);
        for (i,text) in [title,artist].iter().enumerate(){
            if text.is_empty(){continue}
            let label=gtk::Label::new(Some(text));
            label.set_xalign(0.);
            label.set_line_wrap(true);
            label.set_line_wrap_mode(gtk::pango::WrapMode::WordChar);
            label.set_max_width_chars(44);
            if i==0{label.style_context().add_class("heading")}
            if i==2{label.style_context().add_class("warning")}
            body.pack_start(&label,false,false,0);
        }
        let result=Rc::new(RefCell::new(Some(send)));
        let mut buttons=Vec::new();
        for (i,label) in labels.iter().enumerate(){
            let b=gtk::Button::new();
            let caption=gtk::Label::new(Some(label));
            caption.set_xalign(0.);
            caption.set_ellipsize(gtk::pango::EllipsizeMode::End);
            caption.set_max_width_chars(38);
            b.add(&caption);
            b.set_tooltip_text(Some(label));
            if i==0 {b.style_context().add_class("danger")}
            let w=dialog.downgrade();
            let reply=result.clone();
            b.connect_clicked(move |_|{
                if let Some(tx)=reply.borrow_mut().take(){let _=tx.send(Some(i));}
                if let Some(d)=w.upgrade(){d.close()}
            });
            body.pack_start(&b,false,false,0);
            buttons.push(b);
        }
        dialog.connect_response(|d,r|if r!=gtk::ResponseType::DeleteEvent{d.close()});
        dialog.connect_destroy(move |_|{
            gtk::StyleContext::remove_provider_for_screen(&screen,&css);
            if let Some(tx)=result.borrow_mut().take(){let _=tx.send(None);}
        });
        dialog.show_all();
        buttons[0].grab_focus();
    }).map_err(|e|e.to_string())?;
    receive.await.map_err(|e|e.to_string())
}