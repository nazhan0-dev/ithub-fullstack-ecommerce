import { createContext, useContext } from "react";

// ให้ฟอร์ม Login / Register บอกสถานะกับจอคอมข้าง ๆ
export const AuthSceneContext = createContext({ setStatus: () => {}, setLevel: () => {} });
export const useAuthScene = () => useContext(AuthSceneContext);
