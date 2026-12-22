import styled, { css } from "styled-components";
import { List } from "antd";

const SelectableItemList = styled(List.Item)`
  background-color: ${(props) =>
    props["aria-selected"]
      ? css`
         var(--ant-color-primary-bg)
        `
      : undefined};

  :hover {
    cursor: pointer;
    background-color: var(--ant-color-primary-bg);
  }
`;

export default SelectableItemList;
