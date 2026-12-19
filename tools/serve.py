# Serveur local pour tester (port 8642) : fichiers jamais gardes en cache par le navigateur,
# pour toujours voir la derniere version apres une modification.
import http.server, functools, os

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
http.server.ThreadingHTTPServer(('', 8642), functools.partial(NoCache, directory=root)).serve_forever()
