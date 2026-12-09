"""Load the notebook's tagged core cells without duplicating agent logic."""
import contextlib
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory


def load_core(notebook=None):
    notebook = Path(notebook or Path(__file__).with_name('Mishghal.ipynb'))
    document = json.loads(notebook.read_text(encoding='utf-8'))
    workspace = TemporaryDirectory(prefix='mishghal-')
    namespace = {'MISHGHAL_PROJECT_DIR': workspace.name, '_workspace': workspace}
    with contextlib.redirect_stdout(io.StringIO()):
        for cell in document['cells']:
            if 'mishghal-core' in cell.get('metadata', {}).get('tags', []):
                exec(compile(''.join(cell['source']), str(notebook), 'exec'), namespace)
    if 'mishghal' not in namespace:
        raise ValueError('Notebook is missing mishghal-core cell tags.')
    return namespace
