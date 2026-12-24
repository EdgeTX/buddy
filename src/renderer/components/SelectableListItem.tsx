import styled, { css } from "styled-components";
import { Item } from "./ItemList";

const SelectableItemList = styled(Item)`
  background-color: ${(props) =>
    props["aria-selected"]
      ? css`
         var(--ant-color-primary-bg)
        `
      : undefined};

  &:hover {
    cursor: pointer;
    background-color: var(--ant-color-primary-bg);
  }
`;

export default SelectableItemList;
