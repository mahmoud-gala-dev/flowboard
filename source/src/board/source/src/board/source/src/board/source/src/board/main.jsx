import React from 'react';
import { createRoot } from 'react-dom/client';
import './trello.css';
import BoardApp from './BoardApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BoardApp />
  </React.StrictMode>
);
