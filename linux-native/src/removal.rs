use gtk::prelude::*;
use std::{rc::Rc,cell::RefCell};
use tokio::sync::oneshot;

#[tauri::command]
pub async fn confirm_removal(window:tauri::WebviewWindow,labels:[String;6])->Result<bool,String>{
    if window.label()!="main" || labels.iter().any(|s|s.len()>4096 || s.contains('\0')) {
        return Err("Invalid dialog".into())
    }
    let (send,receive)=oneshot::channel();
    let parent=window.clone();
    window.run_on_main_thread(move || {
        let Ok(owner)=parent.gtk_window() else{return};
        let dialog=gtk::Dialog::new();
        dialog.set_transient_for(Some(&owner));
        dialog.set_modal(true);
        dialog.set_title(&labels[0]);
        dialog.set_default_size(430,-1);
        dialog.set_widget_name("yt-remove");
        let Some(screen)=gtk::prelude::WidgetExt::screen(&dialog) else{return};
        let css=gtk::CssProvider::new();
        let _=css.load_from_data(b"#yt-remove {background:#19191f;color:white;font-family:Manrope,sans-serif}
            #yt-remove label {color:#b4b4bf}
            #yt-remove .heading {color:white;font-weight:bold;font-size:18px}
            #yt-remove .warning {background:#321419;color:#ff767c;border-radius:10px;padding:12px}
            #yt-remove button {color:white;background:#292930;border-radius:10px;border:0;padding:10px 18px}
            #yt-remove button:hover {background:#393940}
            #yt-remove button.danger {background:#c92334}
            #yt-remove button.danger:hover {background:#e83042}");
        gtk::StyleContext::add_provider_for_screen(&screen,&css,gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
        let body=dialog.content_area();
        body.set_border_width(20);
        body.set_spacing(14);
        for (i,text) in labels[..4].iter().enumerate(){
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
        let cancel=dialog.add_button(&labels[4],gtk::ResponseType::Cancel);
        dialog.add_button(&labels[5],gtk::ResponseType::Accept).style_context().add_class("danger");
        dialog.set_default_response(gtk::ResponseType::Cancel);
        let result=Rc::new(RefCell::new(Some(send)));
        let reply=result.clone();
        dialog.connect_response(move |d,r|{
            if let Some(tx)=reply.borrow_mut().take(){let _=tx.send(r==gtk::ResponseType::Accept);}
            if r!=gtk::ResponseType::DeleteEvent{d.close()}
        });
        dialog.connect_destroy(move |_|{
            gtk::StyleContext::remove_provider_for_screen(&screen,&css);
            if let Some(tx)=result.borrow_mut().take(){let _=tx.send(false);}
        });
        dialog.show_all();
        cancel.grab_focus();
    }).map_err(|e|e.to_string())?;
    receive.await.map_err(|e|e.to_string())
}