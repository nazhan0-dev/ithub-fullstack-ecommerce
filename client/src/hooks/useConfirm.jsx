import { useRef, useState } from "react";
import ConfirmDialog from "../components/admin/ConfirmDialog";

// ถามยืนยันก่อนลบ: const [confirm, confirmDialog] = useConfirm()
// if (!(await confirm({ title, text }))) return;   และวาง {confirmDialog} ไว้ในหน้า
export default function useConfirm() {
  const [question, setQuestion] = useState(null);
  const answerRef = useRef(null);

  const confirm = (next) =>
    new Promise((resolve) => {
      answerRef.current = resolve;
      setQuestion(next);
    });

  const answer = (value) => {
    answerRef.current?.(value);
    answerRef.current = null;
    setQuestion(null);
  };

  return [confirm, question && <ConfirmDialog {...question} onAnswer={answer} />];
}
