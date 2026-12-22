"""Opens one PDF from standard input, the way the automatic check will read it later (rag.extract_document_text).

document_storage.py starts this as a program of its own, never as part of the app: a file of a few kilobytes can keep pypdf busy
for hours, and only a separate process can be stopped.  It must not import the app, whose settings hold secrets.
"""
import io
import sys

SECONDS = 5                         # of processor time.  100 dense pages take about one or two
MEMORY = 1024 ** 3
FINE, UNREADABLE, TOO_HEAVY = 0, 3, 4


def limit() -> None:
    try:
        import resource
    except ImportError:             # Windows; the caller's own time limit still applies
        return
    for what, soft, hard in ((resource.RLIMIT_CORE, 0, 0), (resource.RLIMIT_CPU, SECONDS, SECONDS + 1),
                             (resource.RLIMIT_AS, MEMORY, MEMORY)):
        try:
            resource.setrlimit(what, (soft, hard))
        except (ValueError, OSError):
            pass                    # macOS has no limit on memory


def main() -> int:
    from pypdf import PdfReader     # outside the try below: a missing package isn't the file's fault
    limit()
    try:
        pages = PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages
        if not len(pages):
            return UNREADABLE
    except MemoryError:
        return TOO_HEAVY
    except Exception:
        return UNREADABLE
    try:
        for page in pages:
            page.extract_text()
    except MemoryError:
        return TOO_HEAVY
    except Exception:
        pass                        # it opens, but its text can't be read, like a scan; that is allowed
    return FINE


if __name__ == "__main__":
    sys.exit(main())
