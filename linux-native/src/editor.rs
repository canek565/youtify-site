use gtk::gdk_pixbuf::prelude::PixbufLoaderExt;
use gtk::prelude::*;
use std::{rc::Rc,cell::RefCell};
use tokio::sync::oneshot;

#[tauri::command]
pub async fn playlist_editor(window:tauri::WebviewWindow,name:String,cover:String,labels:[String;6],profile:Option<(usize,String)>)->Result<Option<(bool,String,usize)>,String>{
    if cover.len()>4000000 || name.len()>4096 || name.contains('\0') || window.label()!="main" || labels.iter().any(|s|s.len()>4096 || s.contains('\0')) {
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
        dialog.set_widget_name("yt-editor");
        let Some(screen)=gtk::prelude::WidgetExt::screen(&dialog) else{return};
        let css=gtk::CssProvider::new();
        let _=css.load_from_data(b"#yt-editor {background:#19191f;color:white;font-family:Manrope,sans-serif}
            #yt-editor entry {background:#101014;color:white;border-radius:10px;padding:8px}
            #yt-editor label {color:#b4b4bf}
            #yt-editor .heading {color:white;font-weight:bold;font-size:18px}
            #yt-editor .warning {background:#321419;color:#ff767c;border-radius:10px;padding:12px}
            #yt-editor button {color:white;background:#292930;border-radius:10px;border:0;padding:10px 18px}
            #yt-editor button:hover {background:#393940}
            #yt-editor button.danger {background:#c92334}
            #yt-editor button.danger:hover {background:#e83042}");
        gtk::StyleContext::add_provider_for_screen(&screen,&css,gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
        let body=dialog.content_area();
        body.set_border_width(20);
        body.set_spacing(14);
        for (i,text) in labels[..2].iter().enumerate(){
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
        let image_button=gtk::Button::with_label(&labels[2]);
        if !cover.is_empty() {
                    let image=gtk::Image::from_icon_name(Some("audio-x-generic"),gtk::IconSize::LargeToolbar);
                    if let Some((mime,data))=cover.split_once(','){
                        if matches!(mime,"data:image/png;base64"|"data:image/jpeg;base64"|"data:image/webp;base64"){
                            let loader=gtk::gdk_pixbuf::PixbufLoader::new();
                            loader.connect_size_prepared(|l,_,_|l.set_size(72,72));
                            let bytes=gtk::glib::base64_decode(data);
                            let decoded=loader.write(&bytes).is_ok();
                            if loader.close().is_ok() && decoded {
                                if let Some(pic)=loader.pixbuf(){image.set_from_pixbuf(Some(&pic))}
                            }
                        }
                    }
            image_button.set_image(Some(&image));
            image_button.set_always_show_image(true);
        }
        if !labels[2].is_empty(){body.pack_start(&image_button,false,false,0);}
        let weak=dialog.downgrade();
        image_button.connect_clicked(move |_|if let Some(d)=weak.upgrade(){d.response(gtk::ResponseType::Apply)});
        let input=gtk::Entry::new();
        input.set_placeholder_text(Some(&labels[3]));
        input.set_max_length(if profile.is_some(){24}else{40});
        input.set_text(&name);
        input.set_activates_default(true);
        body.pack_start(&input,false,false,0);
        let choice=Rc::new(std::cell::Cell::new(0usize));
        if let Some((index,title))=profile {
            choice.set(index.min(4));
            let heading=gtk::Label::new(Some(&title));
            heading.set_xalign(0.);
            body.pack_start(&heading,false,false,0);
            let colors=gtk::Box::new(gtk::Orientation::Horizontal,10);
            let mut buttons=Vec::new();
            for (i,color) in ["#1ed760","#ff3b46","#8f9aff","#ffb340","#40c9ff"].iter().enumerate(){
                let button=gtk::Button::with_label(if i==choice.get(){"✓"}else{" "});
                let style=gtk::CssProvider::new();
                let rule=format!("#yt-editor button.swatch {{background:{color};border-radius:18px;min-width:32px;min-height:32px;padding:0;border:2px solid transparent}} #yt-editor button.swatch:focus {{border-color:white}}");
                let _=style.load_from_data(rule.as_bytes());
                button.style_context().add_class("swatch");
                button.style_context().add_provider(&style,gtk::STYLE_PROVIDER_PRIORITY_APPLICATION+1);
                button.set_tooltip_text(Some(color));
                colors.pack_start(&button,false,false,0);
                buttons.push(button);
            }
            for (i,b) in buttons.iter().enumerate(){
                let selected=choice.clone();
                let siblings:Vec<_>=buttons.iter().map(|v|v.downgrade()).collect();
                b.connect_clicked(move |_|{
                    selected.set(i);
                    for (j,weak) in siblings.iter().enumerate(){
                        if let Some(v)=weak.upgrade(){v.set_label(if i==j{"✓"}else{" "})}
                    }
                });
            }
            body.pack_start(&colors,false,false,0);
        }
        let _cancel=dialog.add_button(&labels[4],gtk::ResponseType::Cancel);
        dialog.add_button(&labels[5],gtk::ResponseType::Accept).style_context().add_class("danger");
        dialog.set_default_response(gtk::ResponseType::Accept);
        let result=Rc::new(RefCell::new(Some(send)));
        let reply=result.clone();
        let field=input.clone();
        dialog.connect_response(move |d,r|{
            if let Some(tx)=reply.borrow_mut().take(){let _=tx.send(match r {gtk::ResponseType::Accept=>Some((false,field.text().to_string(),choice.get())),gtk::ResponseType::Apply=>Some((true,field.text().to_string(),choice.get())),_=>None});}
            if r!=gtk::ResponseType::DeleteEvent{d.close()}
        });
        dialog.connect_destroy(move |_|{
            gtk::StyleContext::remove_provider_for_screen(&screen,&css);
            if let Some(tx)=result.borrow_mut().take(){let _=tx.send(None);}
        });
        dialog.show_all();
        input.grab_focus();input.select_region(0,-1);
    }).map_err(|e|e.to_string())?;
    receive.await.map_err(|e|e.to_string())
}