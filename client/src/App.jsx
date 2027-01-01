import AppRouter from "./routes/AppRouter";
import { Slide, ToastContainer } from "react-toastify";

const App = () => (
  <>
    <ToastContainer position="top-right" autoClose={2500} theme="light" transition={Slide} newestOnTop />
    <AppRouter />
  </>
);

export default App;
