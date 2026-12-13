from http.server import BaseHTTPRequestHandler, HTTPServer
class Handler(BaseHTTPRequestHandler):
    first = True
    def do_GET(self):
        if Handler.first:
            Handler.first = False
            self.send_error(503)
            return
        self.send_response(200)
        self.send_header("Content-Type","image/svg+xml")
        self.end_headers()
        self.wfile.write(b'<svg xmlns="http://www.w3.org/2000/svg" width="42" height="42"><rect width="42" height="42" fill="blue"/></svg>')
HTTPServer(("127.0.0.1",8766),Handler).serve_forever()
