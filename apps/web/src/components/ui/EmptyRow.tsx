// 표에 보여 줄 행이 없을 때 (불러오는 중, 결과 없음) 가운데 안내 한 줄
function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-8 text-center text-slate-500">
        {text}
      </td>
    </tr>
  );
}

export default EmptyRow;
