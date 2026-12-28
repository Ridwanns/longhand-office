"""Exercise directory pagination offline without writing a partial public snapshot."""
import json
import os
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/yahoo-stock-directory.py'

class DirectoryTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        self.target = Path('.pages-data/screener.json')
        self.provider = Mock(__version__='test')
        self.provider.EquityQuery.return_value.to_dict.return_value = {}

    def collect(self, *responses):
        self.provider.screen.side_effect = responses
        with patch.dict(sys.modules, yfinance=self.provider), patch('time.sleep'):
            runpy.run_path(str(SCRIPT))

    def test_retry_same_offset(self):
        self.collect({'total':2,'quotes':[{'symbol':'A'}]}, {'total':1,'quotes':[]},
                     {'total':2,'quotes':[{'symbol':'B'}]}, {'total':1,'quotes':[{'symbol':'C.JK'}]})
        self.assertEqual([c.kwargs['offset'] for c in self.provider.screen.call_args_list],[0,1,1,0])
        us=json.loads(self.target.read_text())['markets']['US']
        self.assertEqual((us['reportedTotal'],us['retrievedUnique'],us['pages']),(2,2,2))

    def test_empty_tail_never_publishes_partial_directory(self):
        with self.assertRaisesRegex(RuntimeError,'US at offset 1'):
            self.collect({'total':2,'quotes':[{'symbol':'A'}]}, *[{'total':1,'quotes':[]}]*3)
        self.assertEqual(self.provider.screen.call_count,4)
        self.assertFalse(self.target.exists())

    def test_malformed_page_fails_immediately(self):
        with self.assertRaisesRegex(RuntimeError,'Invalid Yahoo'):
            self.collect({'total':2,'quotes':None})
        self.assertEqual(self.provider.screen.call_count,1)
        self.assertFalse(self.target.exists())

    def test_timeouts_keep_the_offset_and_original_target(self):
        self.collect({'total':2,'quotes':[{'symbol':'A'}]}, TimeoutError(),
                     {'total':1,'quotes':[{'symbol':'B'}]}, {'total':1,'quotes':[{'symbol':'C.JK'}]})
        self.assertEqual([c.kwargs['offset'] for c in self.provider.screen.call_args_list],[0,1,1,0])

    def test_persistent_timeout_preserves_existing_directory(self):
        self.target.parent.mkdir()
        self.target.write_text('prior')
        with self.assertRaises(TimeoutError):
            self.collect(TimeoutError(),TimeoutError(),TimeoutError())
        self.assertEqual(self.provider.screen.call_count,3)
        self.assertEqual(self.target.read_text(),'prior')

if __name__ == '__main__':
    unittest.main()
