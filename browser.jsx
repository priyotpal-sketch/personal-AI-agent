import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource-variable/source-serif-4/index.css';
import '@fontsource-variable/source-serif-4/wght-italic.css';
import './app/lumen.css';
import Lumen from './app/Lumen.jsx';
createRoot(document.getElementById('root')).render(<Lumen />);
