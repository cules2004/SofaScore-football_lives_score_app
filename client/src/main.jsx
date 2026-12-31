import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import Layout from './Layout.jsx';
import Providers from './Providers.jsx';
import Account from './pages/Account.jsx';
import Accuracy from './pages/Accuracy.jsx';
import Admin from './pages/Admin.jsx';
import Home from './pages/Home.jsx';
import Match from './pages/Match.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import SampleMatch from './pages/SampleMatch.jsx';
import Standings from './pages/Standings.jsx';
import Team from './pages/Team.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Providers>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="tran/:id" element={<Match />} />
            <Route path="bang-xep-hang" element={<Standings />} />
            <Route path="cham-diem" element={<Accuracy />} />
            <Route path="doi/:id" element={<Team />} />
            <Route path="tran-mau" element={<SampleMatch />} />
            <Route path="tai-khoan" element={<Account />} />
            <Route path="quan-tri" element={<Admin />} />
            {/* Đường dẫn này nằm trong email đặt lại mật khẩu do server gửi, không đổi */}
            <Route path="reset-password/:id/:token" element={<ResetPassword />} />
            <Route path="*" element={<h1>Không tìm thấy trang này</h1>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </Providers>
  </StrictMode>,
);
